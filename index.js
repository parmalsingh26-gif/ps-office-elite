require('dotenv').config();
const express = require('express');
const axios = require('axios');
const sqlite3 = require('sqlite3').verbose();
const app = express();

app.use(express.json());
app.use(express.static('public'));

// ========================================================
// 1. DATABASE CONNECTION & SETUP
// ========================================================
const db = new sqlite3.Database('./psg_office.db', (err) => {
    if (err) console.error("❌ DB Error:", err.message);
    else console.log('✅ PSG ENTERPRISE DATABASE CONNECTED.');
});

// Create Tables (Agar nahi hain to ban jayenge)
db.serialize(() => {
    // Users Table
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        role TEXT DEFAULT 'user'
    )`);

    // Signatures Table
    db.run(`CREATE TABLE IF NOT EXISTS signatures (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        name TEXT,
        designation TEXT
    )`);

    // Letters Table (Main Data)
    db.run(`CREATE TABLE IF NOT EXISTS letters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        folder TEXT,
        letter_no TEXT,
        date TEXT,
        receiver TEXT,
        subject TEXT,
        content TEXT,
        sender TEXT,
        designation TEXT,
        enclosures TEXT,
        copy_to TEXT,
        status TEXT DEFAULT 'Draft'
    )`);

    // Reference Config Table (For custom formats)
    db.run(`CREATE TABLE IF NOT EXISTS ref_config (
        user_id INTEGER PRIMARY KEY,
        format TEXT DEFAULT 'DEPT/YYYY/SERIAL',
        last_serial INTEGER DEFAULT 0
    )`);

    // --- AUTO UPGRADE (Agar purana DB hai to naye columns add karega) ---
    const columnsToAdd = [
        { table: 'letters', col: 'enclosures', type: 'TEXT' },
        { table: 'letters', col: 'copy_to', type: 'TEXT' },
        { table: 'letters', col: 'status', type: "TEXT DEFAULT 'Draft'" }
    ];

    columnsToAdd.forEach(item => {
        db.run(`ALTER TABLE ${item.table} ADD COLUMN ${item.col} ${item.type}`, (err) => {
            // Error ignore karo agar column pehle se hai
        });
    });
});


// ========================================================
// 2. AUTHENTICATION (Login / Signup)
// ========================================================

// SIGNUP
app.post('/api/signup', (req, res) => {
    const { username, password, secretCode } = req.body;
    
    // 🔥 MASTER KEY LOGIC (Security)
    const MASTER_KEY = "PSG_BOSS_2026"; 
    let role = 'user'; // Default

    if (secretCode === MASTER_KEY) {
        role = 'admin'; // Sirf code match hone par Admin
    }

    db.run(`INSERT INTO users (username, password, role) VALUES (?, ?, ?)`, 
        [username, password, role], 
        function(err) {
            if (err) return res.status(400).json({ error: "Username already taken!" });
            
            res.json({ 
                success: true, 
                msg: role === 'admin' ? "✅ Admin Account Created!" : "✅ User Account Created!" 
            });
        }
    );
});

// LOGIN
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    db.get(`SELECT * FROM users WHERE username = ? AND password = ?`, [username, password], (err, row) => {
        if (err || !row) return res.status(401).json({ error: "Invalid ID or Password" });
        res.json({ success: true, userId: row.id, role: row.role, username: row.username });
    });
});


// ========================================================
// 3. SIGNATURE BANK API
// ========================================================

app.post('/api/signature/add', (req, res) => {
    const { userId, name, designation } = req.body;
    db.run(`INSERT INTO signatures (user_id, name, designation) VALUES (?, ?, ?)`, [userId, name, designation], function(err) {
        if(err) return res.status(500).json({error: "DB Error"});
        res.json({success: true, id: this.lastID});
    });
});

app.get('/api/signature/list', (req, res) => {
    const { userId } = req.query;
    db.all(`SELECT * FROM signatures WHERE user_id = ?`, [userId], (err, rows) => {
        res.json(rows || []);
    });
});


// ========================================================
// 4. GENERATE LETTER (AI + Auto Numbering)
// ========================================================

app.post('/api/generate', async (req, res) => {
    try {
        const { userId, senderName, designation, receiverName, receiverAddress, subject, reference, roughPoints, folder, shopCode, userDate, enclosures, copyTo } = req.body;

        // --- A. Date & Series Logic ---
        const dateObj = userDate ? new Date(userDate) : new Date(); // Agar user ne date di to wo, nahi to Aaj ki
        const yy = dateObj.getFullYear().toString().slice(-2);
        const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
        const formattedDate = dateObj.toLocaleDateString('en-IN'); // DD/MM/YYYY

        // Check DB for next serial number
        const countQuery = `SELECT COUNT(*) as count FROM letters WHERE folder = ? AND letter_no LIKE ?`;
        const pattern = `%/${yy}/${mm}/%`; 

        db.get(countQuery, [folder, pattern], async (err, row) => {
            if (err) return res.status(500).json({ result: "DB Error during numbering" });

            let srNo = String(row.count + 1).padStart(2, '0');
            
            // Format: E/632/GEN/26/01/01
            const autoLetterNo = `E/${shopCode}/${folder}/${yy}/${mm}/${srNo}`;

            // --- B. AI Generation (Gemini) ---
            const promptText = `
                ACT AS: Senior Private Secretary (Indian Railways Style).
                TASK: Draft a strictly formal letter body.
                
                INPUT DATA:
                - TO: ${receiverName}, ${receiverAddress}
                - SUBJECT: ${subject}
                - REFERENCE: ${reference || "N/A"}
                - POINTS: ${roughPoints}

                GUIDELINES:
                1. Start directly with "To,".
                2. Subject should be BOLD (<b>...</b>).
                3. If reference exists, put it below subject.
                4. Tone: Professional, authoritative, concise.
                5. End with "Yours faithfully," ONLY.
                6. Do NOT include placeholders like [Date] or [Signature], system adds them.
            `;

            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${process.env.GEMINI_API_KEY}`;
            const aiRes = await axios.post(url, { contents: [{ parts: [{ text: promptText }] }] });
            const aiText = aiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
            const cleanText = aiText ? aiText.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>') : "AI Error. Please retry.";

            // --- C. Save to Database ---
            const insert = `INSERT INTO letters (user_id, folder, letter_no, date, receiver, subject, content, sender, designation, enclosures, copy_to, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft')`;
            
            db.run(insert, [userId, folder, autoLetterNo, formattedDate, receiverName, subject, cleanText, senderName, designation, enclosures, copyTo], function(err) {
                if(err) console.error("Save Error:", err.message);
                
                // Return Data to Frontend
                res.json({ result: cleanText, letterNo: autoLetterNo, letterDate: formattedDate });
            });
        });

    } catch (error) {
        console.error("Server Error:", error);
        res.status(500).json({ result: "Server Error" });
    }
});


// ========================================================
// 5. HISTORY & STATUS API
// ========================================================

app.post('/api/history', (req, res) => {
    const { userId, role } = req.body;
    let query = "";
    let params = [];

    if (role === 'admin') {
        // ADMIN: Sabka data dikhega + Username bhi dikhega
        query = `SELECT letters.*, users.username as creator FROM letters LEFT JOIN users ON letters.user_id = users.id ORDER BY letters.id DESC`;
    } else {
        // USER: Sirf apna data
        query = `SELECT * FROM letters WHERE user_id = ? ORDER BY id DESC`;
        params = [userId];
    }

    db.all(query, params, (err, rows) => {
        if(err) return res.status(500).json([]);
        res.json(rows || []);
    });
});

app.post('/api/status', (req, res) => {
    const { id, status } = req.body;
    db.run(`UPDATE letters SET status = ? WHERE id = ?`, [status, id], (err) => {
        res.json({success: !err});
    });
});


// ========================================================
// 6. VOICE ASSISTANT API (J.A.R.V.I.S) 🎤
// ========================================================

// 6. SMART VOICE ASSISTANT API (Phase 1.1 Upgrade) 🎤
app.post('/api/voice-fill', async (req, res) => {
    try {
        const { spokenText } = req.body;

        // 1. IMPROVED PROMPT (Sender Name & Crash Fix)
        const promptText = `
        ACT AS: Smart Executive Assistant for Indian Railways.
        INPUT TEXT: "${spokenText}"

        TASK:
        1. Extract letter details including SENDER NAME.
        2. DETECT INTENT: 
           - If user says "bas", "finish", "done", "generate", "itna hi" -> STOP COMMAND.
        3. OUTPUT FORMAT:
           - Return ONLY valid JSON. Do not add markdown or explanations.

        FIELDS (JSON):
        - senderName (Name/Designation of the person SENDING the letter)
        - receiverName (To whom?)
        - receiverAddress (Location?)
        - subject (Main Topic)
        - roughPoints (Body content)
        - question (String if asking info, NULL if ready to generate)

        EXAMPLE:
        Input: "Main SSE Tele hu, DRM ko letter likhna hai chutti ke liye, bas."
        Output: { "senderName": "SSE Tele", "receiverName": "DRM", "subject": "Leave Application", "question": null }
        `;

        // 2. CALL GEMINI API
        // ✅ Correct URL for Stable Model (1500 limit)
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`;
        const aiRes = await axios.post(url, { contents: [{ parts: [{ text: promptText }] }] });

        let rawText = aiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        
        // 3. ROBUST CLEANING (Fixes Connection Error on Long Text) 🛡️
        if (rawText) {
            // Remove markdown code blocks
            rawText = rawText.replace(/```json/g, "").replace(/```/g, "").trim();
            
            // Find valid JSON brackets (Start { and End })
            const firstBrace = rawText.indexOf('{');
            const lastBrace = rawText.lastIndexOf('}');
            
            if (firstBrace !== -1 && lastBrace !== -1) {
                rawText = rawText.substring(firstBrace, lastBrace + 1);
            }
        }

        const jsonData = JSON.parse(rawText);
        res.json({ success: true, data: jsonData });

    } catch (error) {
        // 1. एरर को छोटा करके दिखाएं
        console.error("❌ Error:", error.message);

        // 2. अगर Google ने रोका (Limit Reached - 429)
        if (error.response && error.response.status === 429) {
            console.log("⚠️ Google API Limit Reached (Wait 1 min)");
            
            // AI को बोलने दें कि सर्वर बिजी है
            return res.json({ 
                success: true, 
                data: { 
                    question: "Server abhi busy hai sir. Kripya 1 minute ruk kar try karein.", 
                    senderName: null 
                } 
            });
        }

        // 3. कोई और एरर
        res.status(500).json({ success: false, error: "Internal Server Error" });
    }
});
  

// ========================================================
// 7. SERVER START
// ========================================================
const PORT = 3001;
app.listen(PORT, () => {
    console.log(`\n🚀 PSG ULTIMATE SYSTEM LIVE: http://localhost:${PORT}`);
    console.log(`🔒 Admin Secret Code: PSG_BOSS_2026`);
});