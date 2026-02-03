require('dotenv').config();
const express = require('express');
const axios = require('axios');
const sqlite3 = require('sqlite3').verbose();
const admin = require("firebase-admin");
const serviceAccount = process.env.FIREBASE_CONFIG ? JSON.parse(process.env.FIREBASE_CONFIG) : require("./serviceAccountKey.json");
const User = require('./models/User');
const Letter = require('./models/Letter');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});
console.log("🔥 Firebase Admin Connected");
const mongoose = require('mongoose');

// MongoDB Connect (New Code)
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log("✅ MongoDB Atlas Connected"))
  .catch((err) => console.log("❌ MongoDB Error:", err));
const app = express();

app.use(express.json());
app.use(express.static('public'));
// ==========================================
// 🚀 SMART LOGIN API (Google + Email + Mobile)
// ==========================================
app.post('/api/login', async (req, res) => {
    // Frontend se ab hume mobile aur type bhi milega
    const { token, email, name, photo, mobile, type, uid } = req.body;

    try {
        let userEmail = email;
        let userName = name;
        let userPhoto = photo;
        let googleId = uid;

        // CASE 1: Agar Google Login hai to Token verify karo
        if (type === 'google' && token) {
            const decodedToken = await admin.auth().verifyIdToken(token);
            userEmail = decodedToken.email;
            userName = decodedToken.name;
            userPhoto = decodedToken.picture;
            googleId = decodedToken.uid;
        }

        // 2. Database me check karo User pehle se hai kya?
        let user = await User.findOne({ email: userEmail });

        if (!user) {
            // 🆕 Naya User Banao (Mobile number ke sath)
            user = new User({ 
                name: userName, 
                email: userEmail, 
                photo: userPhoto, 
                googleId: googleId,
                mobile: mobile || "", // Mobile number save karega
                role: 'user'          // Default role 'user' rahega
            });
            await user.save();
            console.log("🆕 New User Created:", userName);
        } else {
            // Purana user hai, par agar mobile number abhi mila hai to update karo
            if (mobile && !user.mobile) {
                user.mobile = mobile;
                await user.save();
            }
            console.log("👤 User Logged In:", userName);
        }

        // User ka data wapas frontend ko bhejo
        res.json({ success: true, user });

    } catch (error) {
        console.error("Login Error:", error);
        res.status(401).json({ success: false, message: "Login Failed" });
    }
});
// ==========================================
// 🔒 SECURE ADMIN LOGIN (Hidden from Public)
// ==========================================
// --- ADMIN STATS ROUTE (Real Database Connected) ---
app.get('/api/admin/stats', async (req, res) => {
    try {
        // 1. Users gino
        const userCount = await User.countDocuments();

        // 2. Letters gino (Try-Catch taaki error na aaye)
        let letterCount = 0;
        try {
            letterCount = await Letter.countDocuments();
        } catch (err) {
            console.log("Letter counting error:", err.message);
        }
        
        // 3. Jawab bhejo
        res.json({ success: true, userCount: userCount, letterCount: letterCount }); 
    } catch (e) {
        console.error("Stats Error:", e);
        res.json({ success: false, userCount: 0, letterCount: 0 });
    }
});
// --- ADMIN: GET USER LIST (Naya Code) ---
app.get('/api/admin/users', async (req, res) => {
    try {
        // Database se users ki list mangwana
        const users = await User.find({}, 'name email mobile photo role createdAt');
        res.json({ success: true, users: users });
    } catch (e) {
        console.error(e);
        res.json({ success: false, message: "Error fetching users" });
    }
});
app.post('/api/admin-login', (req, res) => {
    const { username, password } = req.body;

    // 1. यहाँ अपना पासवर्ड सेट करें
    const SECURE_USER = "admin"; 
    const SECURE_PASS = "Nyay@2026#Boss"; // <--- यह पासवर्ड HTML में नहीं दिखेगा

    // 2. चेक करें
    if (username === SECURE_USER && password === SECURE_PASS) {
        const adminUser = { 
            name: "System Admin", 
            email: "admin@nyaysahayak.com",
            photo: "https://ui-avatars.com/api/?name=Admin+Boss&background=0D8ABC&color=fff",
            role: "admin"
        };
        console.log("🚨 Admin Login Access Granted!");
        res.json({ success: true, user: adminUser });
    } else {
        console.log("❌ Failed Admin Attempt:", username);
        res.status(401).json({ success: false, message: "Invalid Access Credentials" });
    }
});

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
// --- 4. GENERATE LETTER (Final Fixed & Upgraded Logic) ---
app.post('/api/generate', async (req, res) => {
    try {
        // 1. Data Receive
        const { userId, senderName, designation, receiverName, receiverAddress, subject, reference, roughPoints, folder, shopCode, userDate, docType } = req.body;

        // 2. Date & Series Logic
        const dateObj = userDate ? new Date(userDate) : new Date();
        const yy = dateObj.getFullYear().toString().slice(-2);
        const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
        const formattedDate = dateObj.toLocaleDateString('en-IN'); // DD/MM/YYYY

        // 3. Serial Number Logic (MongoDB)
        const pattern = `/${yy}/${mm}/`;
        const count = await Letter.countDocuments({ 
            folder: folder, 
            letter_no: { $regex: pattern } 
        });
        const srNo = String(count + 1).padStart(2, '0');
        
        // Format: E/632/GEN/26/01/01
        const autoLetterNo = `E/${shopCode}/${folder}/${yy}/${mm}/${srNo}`;

        // === SMART FORMATTING LOGIC (Clean & Professional) ===
        let formatGuide = "";
        
        if (docType === 'Memo' || docType === 'Note') {
            formatGuide = `
            - TITLE: Center align a Title "MEMORANDUM" or "NOTE" (use <b> tag).
            - NO SALUTATION: Do NOT use 'To' or 'Dear'. Start directly with "Sub:".
            - NO ENDING: Do NOT use 'Yours faithfully'. Just stop after the content.
            `;
        } else if (docType === 'Proposal') {
            formatGuide = `
            - TITLE: Center align "PROPOSAL" (use <b> tag).
            - NO SALUTATION: Do NOT use 'To' or 'Dear'. Start directly with "Sub:".
            - STRUCTURE: 1. Background, 2. Justification, 3. Financial Implications.
            - ENDING: Ends with "Submitted for approval,".
            `;
        } else {
            // Default Letter Format (Indian Govt Style)
            formatGuide = `
            - STRUCTURE:
              1. Write "To," (Left aligned)
              2. Receiver Name & Address (Left aligned, next line)
              3. "Sub:" (Indented with 4 spaces)
              4. "Ref:" (Indented, if any)
              5. Body Paragraphs (Justified)
            - ENDING: End strictly with "Yours faithfully,".
            `;
        }

        // 4. AI Generation (Strict HTML Mode)
        const promptText = `
            ACT AS: Senior Govt Officer (Indian Railways Style).
            TASK: Draft a strictly formal ${docType || 'Letter'} in clean HTML format.
            
            INPUT DATA:
            - TO: ${receiverName}, ${receiverAddress}
            - SUBJECT: ${subject}
            - REFERENCE: ${reference || "N/A"}
            - POINTS: ${roughPoints} 

            CRITICAL RULES (STRICTLY FOLLOW):
            1. **NO HEADER**: Do NOT write 'Letter No', 'Date', or 'From' at the top. (System adds these).
            2. **NO SENDER NAME**: Do NOT write the Sender's Name or Designation at the end. (System adds these).
            3. **NO MARKDOWN**: Do NOT use **bold** symbols. Use <b> tag ONLY for Subject/Titles. Do NOT bold the whole body.
            4. **FORMAT**: Use <br> for line breaks and <p> for paragraphs.
            
            SPECIFIC GUIDE:
            ${formatGuide}
        `;

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${process.env.GEMINI_API_KEY}`;
        const aiRes = await axios.post(url, { contents: [{ parts: [{ text: promptText }] }] });
        
        let aiText = aiRes.data.candidates?.[0]?.content?.parts?.[0]?.text || "AI Error.";
        // Clean up markdown if AI adds it by mistake (Updated Logic)
        const cleanText = aiText.replace(/```html/g, '').replace(/```/g, '');

        // --- 5. Save to MongoDB (BRAHMASTRA MODE 🛡️) ---
        
        // Step A: ID Dhundo (User ki ya Admin ki)
        let finalUserId = userId;
        
        // Agar userId nahi mili, to Admin dhundo
        if (!finalUserId) {
            console.log("⚠️ User ID missing. Finding backup...");
            const adminUser = await User.findOne();
            
            if (adminUser) {
                finalUserId = adminUser._id;
                console.log("✅ Backup found: Admin ID used.");
            } else {
                finalUserId = "000000000000000000000000"; 
                console.log("⚠️ No User found. Using Dummy ID.");
            }
        }

        // Step B: Ab Save Karo
        const newLetter = new Letter({
            userId: finalUserId, 
            folder: folder || "General",
            letter_no: autoLetterNo,
            date: formattedDate,
            receiver: receiverName || "Unknown",
            topic: subject || "Untitled Draft",
            finalContent: cleanText || "Error in AI Text",
            sender: senderName || "System",
            designation: designation || "Office",
            enclosures: "Nil",
            status: "Draft"
        });

        await newLetter.save();
        console.log("✅ Letter Saved Successfully!");

        // 6. Frontend ko jawab bhejo
        res.json({ result: cleanText, letterNo: autoLetterNo, letterDate: formattedDate });

    } catch (error) { 
        console.error("Generate Error:", error);
        res.status(500).json({ result: "Server Error" });
    }
});

// ========================================================
// 5. HISTORY & STATUS API
// ========================================================
// --- 5. HISTORY API (Final Secure Version 🔒) ---
app.post('/api/history', async (req, res) => {
    const { userId, role } = req.body;

    try {
        let letters;

        // SCENARIO 1: ADMIN (Sabka Data)
        if (role === 'admin') {
            console.log("🛡️ Admin viewing ALL history");
            letters = await Letter.find().sort({ createdAt: -1 });
        } 
        
        // SCENARIO 2: NORMAL USER (Sirf Khud Ka Data)
        // Check karenge ki userId asli hai (null nahi hai)
        else if (userId && userId !== 'null' && userId !== 'undefined') {
            console.log(`👤 User viewing OWN history: ${userId}`);
            letters = await Letter.find({ userId: userId }).sort({ createdAt: -1 });
        }
        
        // SCENARIO 3: LOGOUT/ERROR (Kuch mat dikhao)
        // Agar userId nahi mili, to security ke liye list khali rakho
        else {
            console.log("⚠️ No ID found. Showing Empty List for security.");
            letters = []; 
        }
        
        res.json(letters); 

    } catch (e) {
        console.error("History Error:", e);
        res.json([]); 
    }
});


// ========================================================
// 6. VOICE ASSISTANT API (J.A.R.V.I.S) 🎤
// ========================================================

/// 🎤 DIRECT VOICE CAPTURE (बिना AI के सीधा डेटा भरना)
app.post('/api/voice-fill', (req, res) => {
    res.json({ status: "Done" });
});

// ========================================================
// 7. SERVER START
// ========================================================
const PORT = 3001;
app.listen(PORT, () => {
    console.log(`\n🚀 PSG ULTIMATE SYSTEM LIVE: http://localhost:${PORT}`);
    console.log(`🔒 Admin Secret Code: PSG_BOSS_2026`);
});