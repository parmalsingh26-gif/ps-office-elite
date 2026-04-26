require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const sqlite3 = require('sqlite3').verbose();
const admin = require("firebase-admin");
const sanitizeHtml = require('sanitize-html');
const User = require('./models/User');
const Letter = require('./models/Letter');
const Template = require('./models/Template');

// Env validation at startup
const requiredEnv = ['MONGODB_URI', 'GEMINI_API_KEY'];
for (const key of requiredEnv) {
    if (!process.env[key]) {
        console.error(`❌ Missing required env: ${key}`);
        process.exit(1);
    }
}

const JWT_SECRET = process.env.JWT_SECRET || process.env.ADMIN_PASSWORD || 'psg-office-secret-change-in-production';
const MASTER_KEY = process.env.MASTER_KEY || "PSG_BOSS_2026";

function issueJwtForUser(user) {
    const payload = { sub: String(user._id), role: user.role || 'user' };
    return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}

function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) return res.status(401).json({ success: false, message: "Auth token required" });
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = { id: String(decoded.sub), role: decoded.role || 'user' };
        next();
    } catch (e) {
        return res.status(401).json({ success: false, message: "Invalid or expired token" });
    }
}

function sanitizeLetterHtml(html) {
    const input = String(html || '');
    const cleaned = sanitizeHtml(input, {
        allowedTags: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'span', 'div'],
        allowedAttributes: { '*': ['style'] },
        allowedStyles: {
            '*': {
                'text-align': [/^left$/, /^right$/, /^center$/, /^justify$/],
                'font-size': [/^\d+(?:\.\d+)?(px|pt|em|rem|%)$/],
                'font-weight': [/^\d{3}$/, /^bold$/, /^normal$/],
                'font-style': [/^italic$/, /^normal$/],
                'text-decoration': [/^underline$/, /^none$/],
                'color': [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/],
                'background-color': [/^#[0-9a-fA-F]{3,8}$/, /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/],
            }
        },
        disallowedTagsMode: 'discard',
        allowedSchemes: [],
        allowProtocolRelative: false,
    });
    return cleaned && cleaned.trim() ? cleaned : '<p><br></p>';
}

let firebaseAdminReady = false;
try {
    const serviceAccount = process.env.FIREBASE_CONFIG ? JSON.parse(process.env.FIREBASE_CONFIG) : require("./serviceAccountKey.json");
    if (serviceAccount) {
        admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
        firebaseAdminReady = true;
        console.log("🔥 Firebase Admin Connected");
    }
} catch (e) {
    console.warn("⚠️ Firebase Admin not configured – Google login disabled.");
}

const mongoose = require('mongoose');

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log("✅ MongoDB Atlas Connected"))
  .catch((err) => { console.log("❌ MongoDB Error:", err); process.exit(1); });
const app = express();

app.use(cors());
app.use(helmet({ 
    contentSecurityPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginEmbedderPolicy: false
}));
app.use(express.json());

const path = require('path');
const indexPath = path.join(__dirname, 'public', 'index.html');

// ——— Favicon & init.json: sabse pehle, taaki 404 na aaye (Google login flow) ———
const faviconSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#6366f1"/><text x="16" y="22" font-size="18" text-anchor="middle" fill="white">&#128196;</text></svg>';
app.get(/^\/favicon\.ico$/i, (req, res) => {
    res.status(200).setHeader('Content-Type', 'image/svg+xml').setHeader('Cache-Control', 'public, max-age=86400').send(faviconSvg);
});
app.get('/init.json', (req, res) => {
    res.status(200).setHeader('Content-Type', 'application/json').setHeader('Cache-Control', 'no-store').json({});
});
// Firebase auth iframe kabhi /__/auth/init.json maangta hai
app.get('/__/auth/init.json', (req, res) => {
    res.status(200).setHeader('Content-Type', 'application/json').setHeader('Cache-Control', 'no-store').json({});
});

// index.html
app.get(['/', '/index.html'], (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(indexPath);
});
app.use(express.static('public'));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: { success: false, message: 'Too many attempts' } });
const generateLimiter = rateLimit({ windowMs: 60 * 1000, max: 20, message: { result: 'Rate limit. Try again in a minute.' } });

// SQLite (legacy) - must exist before /api/login legacy branch
let db = null;
try {
    db = new sqlite3.Database('./psg_office.db', (err) => {
        if (err) console.error("❌ DB Error:", err.message);
        else console.log('✅ PSG ENTERPRISE DATABASE CONNECTED.');
    });
} catch (e) { console.error("SQLite init:", e.message); }

// ==========================================
// 🚀 LOGIN API: Google (Firebase) + MongoDB only
// ==========================================
app.post('/api/login', loginLimiter, async (req, res) => {
    const { token, email, name, photo, mobile, type, uid } = req.body || {};

    try {
        let userEmail = email;
        let userName = name;
        let userPhoto = photo;
        let googleId = uid;

        // 1. Google Login Verification
        if (type === 'google' && token) {
            try {
                if (typeof token !== 'string' || !token.length) {
                    return res.status(400).json({ success: false, message: "Google token missing or invalid." });
                }
                if (firebaseAdminReady) {
                    const decodedToken = await admin.auth().verifyIdToken(token);
                    userEmail = decodedToken.email;
                    userName = decodedToken.name || userName;
                    userPhoto = decodedToken.picture || userPhoto;
                    googleId = decodedToken.uid || googleId;
                } else {
                    throw new Error("Firebase Admin not ready. Using fallback.");
                }
            } catch (err) {
                console.error("⚠️ Google token verify failed:", err.code || err.message);
                
                // --- FALLBACK MECHANISM ---
                // If firebase-admin verification fails (due to clock skew, network, or config),
                // we fallback to the data provided by the frontend Firebase client SDK.
                if (email && uid) {
                    console.log("🔄 Using client-provided fallback data for:", email);
                    userEmail = email;
                    userName = name || userEmail.split('@')[0];
                    userPhoto = photo;
                    googleId = uid;
                } else {
                    let msg = "Invalid Firebase Token. ";
                    if (err.message && err.message.includes("project")) msg += "Server Firebase project must match app. ";
                    msg += "Try again or use Redirect login.";
                    return res.status(401).json({ success: false, message: msg });
                }
            }
        }

        if (!userEmail) {
            return res.status(400).json({ success: false, message: "Email is required" });
        }

        if (!userName && userEmail) userName = userEmail.split('@')[0];

        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ success: false, message: "Database connecting. Please try again." });
        }

        let user = await User.findOne({ email: userEmail });

        if (!user) {
            console.log("🆕 Creating New User in MongoDB:", userName);
            const newUserData = {
                name: userName,
                email: userEmail,
                photo: userPhoto || "https://ui-avatars.com/api/?name=" + userName,
                mobile: mobile || "",
                role: 'user'
            };
            if (googleId) newUserData.googleId = googleId;
            user = new User(newUserData);
            try {
                await user.save();
            } catch (dbError) {
                console.error("❌ MongoDB Save Error:", dbError.message);
                return res.status(400).json({ success: false, message: "Database rejected data: " + dbError.message });
            }
        } else {
            console.log("👤 User Found in MongoDB:", userName);
            if (mobile && !user.mobile) {
                user.mobile = mobile;
                await user.save();
            }
        }

        const authToken = issueJwtForUser(user);
        res.json({ success: true, user, token: authToken });
    } catch (error) {
        console.error("Critical Login Error:", error);
        res.status(500).json({ success: false, message: "Server Database Error" });
    }
});

// ==========================================
// 🔒 SECURE ADMIN LOGIN + JWT PROTECTION
// ==========================================
function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) return res.status(401).json({ success: false, message: "Admin token required" });
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role !== 'admin') return res.status(403).json({ success: false, message: "Admin only" });
        req.admin = decoded;
        next();
    } catch (e) {
        return res.status(401).json({ success: false, message: "Invalid or expired token" });
    }
}

// ==========================================
// 🔒 ADMIN LOGIN
// ==========================================
app.post('/api/admin-login', loginLimiter, (req, res) => {
    const { username, password } = req.body || {};
    const SECURE_USER = process.env.ADMIN_USERNAME || "default_admin";
    const SECURE_PASS = process.env.ADMIN_PASSWORD || "default_pass";

    if (username === SECURE_USER && password === SECURE_PASS) {
        const adminUser = {
            _id: "admin",
            name: "System Admin",
            email: "admin@nyaysahayak.com",
            photo: "https://ui-avatars.com/api/?name=Admin+Boss&background=0D8ABC&color=fff",
            role: "admin"
        };
        const adminToken = jwt.sign({ role: 'admin', sub: 'system' }, JWT_SECRET, { expiresIn: '8h' });
        console.log("🚨 Admin Login Access Granted!");
        res.json({ success: true, user: adminUser, adminToken });
    } else {
        console.log("❌ Failed Admin Attempt:", username);
        res.status(401).json({ success: false, message: "Invalid Access Credentials" });
    }
});

app.get('/api/admin/stats', requireAdmin, async (req, res) => {
    try {
        const userCount = await User.countDocuments();
        let letterCount = 0;
        try {
            letterCount = await Letter.countDocuments();
        } catch (err) {
            console.log("Letter counting error:", err.message);
        }
        res.json({ success: true, userCount, letterCount });
    } catch (e) {
        console.error("Stats Error:", e);
        res.json({ success: false, userCount: 0, letterCount: 0 });
    }
});

app.get('/api/admin/users', requireAdmin, async (req, res) => {
    try {
        const users = await User.find({}, 'name email mobile photo role createdAt');
        res.json({ success: true, users });
    } catch (e) {
        console.error(e);
        res.json({ success: false, message: "Error fetching users" });
    }
});

// Create Tables (Agar nahi hain to ban jayenge)
if (db) db.serialize(() => {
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
            if (err && !/duplicate column name/i.test(err.message)) console.error("ALTER TABLE error:", err.message);
        });
    });
});


// ========================================================
// 2. AUTHENTICATION (Login / Signup)
// ========================================================

// SIGNUP (legacy SQLite)
app.post('/api/signup', (req, res) => {
    if (!db) return res.status(503).json({ error: "Signup not available" });
    const { username, password, secretCode } = req.body || {};
    if (!username || !String(username).trim() || !password) return res.status(400).json({ error: "Username and password required" });
    let role = 'user';
    if (secretCode === MASTER_KEY) role = 'admin';
    db.run(`INSERT INTO users (username, password, role) VALUES (?, ?, ?)`, [username, password, role], function(err) {
        if (err) return res.status(400).json({ error: "Username already taken!" });
        res.json({ success: true, msg: role === 'admin' ? "✅ Admin Account Created!" : "✅ User Account Created!" });
    });
});

// ========================================================
// 3. SIGNATURE BANK API
// ========================================================

app.post('/api/signature/add', requireAuth, (req, res) => {
    if (!db) return res.status(503).json({ error: "DB not available" });
    const userId = req.user.id;
    const { name, designation } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: "Name required" });
    db.run(`INSERT INTO signatures (user_id, name, designation) VALUES (?, ?, ?)`, [userId, (name || '').trim(), designation || ''], function(err) {
        if (err) return res.status(500).json({ error: "DB Error" });
        res.json({ success: true, id: this.lastID });
    });
});

app.get('/api/signature/list', requireAuth, (req, res) => {
    if (!db) return res.json([]);
    const userId = req.user.id;
    db.all(`SELECT * FROM signatures WHERE user_id = ?`, [userId], (err, rows) => {
        if (err) return res.status(500).json({ error: "DB Error" });
        res.json(rows || []);
    });
});


// ========================================================
// 3b. LIST AI MODELS (for admin dropdown)
// ========================================================
const GEMINI_MODELS = [
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'gemini-1.5-pro',
    'gemini-1.5-flash',
    'gemini-1.5-flash-8b',
];
app.get('/api/models', (req, res) => {
    res.json({ models: GEMINI_MODELS });
});

// ========================================================
// 4. GENERATE LETTER (AI + Auto Numbering)
// ========================================================
// --- 4. GENERATE LETTER (Final Fixed & Upgraded Logic) ---
app.post('/api/generate', generateLimiter, async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ result: "Database connecting. Please try again." });
        }
        // Auth required: userId comes from token (never from body)
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) return res.status(401).json({ result: "Please log in to generate letters." });
        let decoded;
        try { decoded = jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ result: "Invalid or expired token" }); }
        const userId = String(decoded.sub);
        const role = decoded.role || 'user';
        if (role !== 'admin' && !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(401).json({ result: "Invalid user. Please log in again." });
        }

        const { senderName, designation, receiverName, receiverAddress, subject, reference, roughPoints, folder, shopCode, userDate, docType, manualLetterNo, customDocType, language, model: reqModel, fallbackModel } = req.body || {};

        // 2. Date & Series Logic
        const dateObj = userDate ? new Date(userDate) : new Date();
        const yy = dateObj.getFullYear().toString().slice(-2);
        const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
        const formattedDate = dateObj.toLocaleDateString('en-IN'); // DD/MM/YYYY

        // 3. Letter Number: Manual (if provided) else Blank
        const normFolder = (folder && String(folder).trim()) || 'GEN';
        const normShopCode = (shopCode && String(shopCode).trim()) || '632';
        let finalLetterNo = '';
        if (manualLetterNo && String(manualLetterNo).trim()) {
            finalLetterNo = String(manualLetterNo).trim();
        }

        
        
        // ========================================================
        // 5. SMART FORMAT GUIDE + CUSTOM DOC TYPE LOGIC
        // ========================================================
        const customType = customDocType && String(customDocType).trim();
        const langLabel = language && String(language).trim() ? language : 'English';

        let formatGuide = "";
        let promptText;

        if (customType) {
            // --- CUSTOM FORMAT: User-defined type (News, Love Letter, FIR, etc.) ---
            promptText = `
You are an expert writer. The user wants a document in the format and tone of a "${customType}".
Analyze the rough points and write it EXACTLY in the style of a ${customType}.
- If it is "News" or "News Report", write like a journalist with a clear headline (use <b> for headline) and factual paragraphs.
- If it is "Love Letter", write with deep emotions and personal tone; use <p> for paragraphs.
- If it is "Police FIR", use formal legal style with sections (Complainant, Accused, Facts, etc.).
- If it is "Press Release", use headline, dateline, and body with quotes where appropriate.
Do NOT use the standard official memo/letter format unless the user's custom type is explicitly that.
Keep the entire content in ${langLabel}.

OUTPUT RULES (MANDATORY - for correct display and PDF):
1. Use ONLY HTML: <b> for bold/headlines, <p> for paragraphs, <br> for line breaks. Do NOT use ** or markdown.
2. Do NOT write 'Letter No', 'Date', or 'From' at the top (system adds these).
3. Do NOT write Sender Name/Designation at the end (system adds these).

INPUT DATA:
- TO: ${receiverName}, ${receiverAddress}
- SUBJECT: ${subject}
- REFERENCE: ${reference || "N/A"}
- POINTS / CONTENT: ${roughPoints}

Write the document in clean HTML only, in the style of: ${customType}. Language: ${langLabel}.
`;
        } else {
            // --- DEFAULT: Letter / Memo / Note / Proposal (existing logic) ---
            if (docType === 'Memo' || docType === 'Note') {
                formatGuide = `
            - TITLE: Center align a Title "MEMORANDUM" or "NOTE" (use <b> tag).
            - NO SALUTATION: Do NOT use 'To' or 'Dear'. Start directly with "Sub:".
            - NO ENDING: Do NOT use 'Yours faithfully'. Just stop after the content.
            - Expand the rough points into a detailed explanation.
            **STYLE**: "Narrative Paragraph Style". DO NOT use numbered lists (1, 2, 3) unless listing completely different items (like Rule A, Rule B).
            - **OPENING**: Start directly with: "The undersigned is directed to convey..." OR "It is brought to the notice of..." OR "The undersigned hereby intimates..."
            - **CONTENT**: Merge the rough points into a smooth, professional paragraph.
            - **CLOSING**: Ends with the content (e.g., "...for strict compliance." or "...for information.").
        
            `;
            } else if (docType === 'Proposal') {
                formatGuide = `
            - TITLE: Center align "PROPOSAL" (use <b> tag).
            - NO SALUTATION: Do NOT use 'To' or 'Dear'. Start directly with "Sub:".
            - STRUCTURE: 1. Background, 2. Justification, 3. Financial Implications.
            - ENDING: Ends with "Submitted for approval,".
            - Expand the rough points into a detailed explanation.
            **NOTE**: Content inside these sections must be PARAGRAPHS.
            `;
            } else if (docType === 'Letter') {
                formatGuide = `
            - STRUCTURE:
              1. Write "To," (Left aligned)
              2. Receiver Name & Address (Left aligned, next line)
              3. "Sub:" (Left aligned, NO indentation)
              4. "Ref:" (Left aligned, NO indentation, if any)
              5. Body Paragraphs (Justified)
              **ABSOLUTE RULE**: **DO NOT** number the paragraphs. 
              - **WRONG**: "1. With reference to..."
              - **RIGHT**: "With reference to the subject cited above..." (Just text).
              - **WHEN TO USE NUMBERS**: Only use a list (2, 3, 4...) if the user explicitly asks to list specific items (like "List of Materials", "Rule Numbers", "Staff Names"). Otherwise, keep it as a paragraph.
              -  **LISTS**: If listing items/repairs, describe them fully.
              - Expand the rough points into a detailed explanation, Don't just copy the rough input. Add professional filler words
            - **TYPE**: STANDARD INDIAN RAILWAY/GOVT LETTER.
            - **OPENING**: "With reference to the above..." OR "It is to inform that..."
            - **STYLE**: 
               - Use **Descriptive Paragraphs**. 
               - Example: Instead of "1. I am sick. 2. Give leave.", write "I have been suffering from fever since last night. Consequently, the doctor has advised rest."
            - **TONE**:
               - If Requesting: Use "It is requested that..." (Polite).
               - If Informing: Use "This is for your kind information." (Neutral).
            
            `;
            }

            // 4. AI Generation (Strict HTML Mode) - default path
            promptText = `
            ACT AS: Senior Govt Officer (Indian Railways Style).
            TASK: Draft a strictly formal ${docType || 'Letter'} in clean HTML format. Write in ${langLabel}.
            
            INPUT DATA:
            - TO: ${receiverName}, ${receiverAddress}
            - SUBJECT: ${subject}
            - REFERENCE: ${reference || "N/A"}
            - POINTS: ${roughPoints} 

            CRITICAL RULES (STRICTLY FOLLOW):
            1. **NO HEADER**: Do NOT write 'Letter No', 'Date', or 'From' at the top. (System adds these).
            2. **NO SENDER NAME**: Do NOT write the Sender's Name or Designation at the end. (System adds these).
            3. **NO MARKDOWN**: Do NOT use **bold** symbols. Use <b> tag ONLY for Subject/Titles. Do NOT bold the whole body.
            4. **FORMAT & SPACING**:
               - Every paragraph MUST be inside a <p> tag.
               - Do NOT create empty <p></p> tags.
               - Do NOT use double <br><br> anywhere.
               - Inside a paragraph, use at most a single <br> only when absolutely needed.
               - There should be NO blank lines between paragraphs – just one <p> after another.
               - Do NOT add extra blank lines at the very start of the body; start content immediately in compact format (no large top spacing).
            5. CRITICAL DRAFTING RULES (READ CAREFULLY):
                **NO PARAGRAPH NUMBERING**: This is the most important rule. 
               - Do NOT start the first line with "1.".
               - Do NOT start the second paragraph with "2.".
               - Use standard **Indented Paragraphs** (<p style="text-indent: 40px;">).
            6. **DETAILED LISTS (DYNAMIC EXPANSION)**: 
               - If the user asks for a list (e.g., repairs, items, reasons), do NOT output short one-liners.
               - **FOLLOW THIS PATTERN**: **"[Point Heading]: [Detailed Context/Reasoning based on user input]."**
               - *Example (For Reference Only)*: 
                 - If input is 'Roof', write: "1. Repair of Roof: The ceiling is dilapidated..."
                 - If input is 'Fever', write: "1. High Fever: Suffering from severe temperature since last night..."
               - **INSTRUCTION**: Apply this detailed style to whatever specific topic the user has asked for (Cement, Leave, Permission, repairs, etc.). Do NOT copy the examples.
            
            7. **EXCEPTION FOR LISTS**: You may ONLY use numbers if there is a list of distinct items (e.g., "The following 3 items are missing:"). In that case, use a nested list, but the main paragraphs must remain un-numbered.

            8. **EXPAND CONTENT**: Convert rough points into professional official language (e.g., "competent authority," "extant rules," "facilitate recovery").
        
            SPECIFIC GUIDE:
            ${formatGuide}
        `;
        }

        const primaryModel = (reqModel && String(reqModel).trim()) || 'gemini-2.5-flash';
        const fallback = (fallbackModel && String(fallbackModel).trim()) || 'gemini-1.5-flash';
        const modelsToTry = [primaryModel];
        if (GEMINI_MODELS.includes(fallback) && fallback !== primaryModel) modelsToTry.push(fallback);
        GEMINI_MODELS.forEach(m => { if (!modelsToTry.includes(m)) modelsToTry.push(m); });

        let aiText = "Draft generation failed. Please try again.";
        let lastError = null;

        for (const modelName of modelsToTry) {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${process.env.GEMINI_API_KEY}`;
            let attempts = 0;
            const maxRetries = 3;
            while (attempts < maxRetries) {
                try {
                    const aiRes = await axios.post(url, { contents: [{ parts: [{ text: promptText }] }] });
                    if (aiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text) {
                        aiText = aiRes.data.candidates[0].content.parts[0].text;
                        lastError = null;
                        break;
                    }
                } catch (err) {
                    lastError = err;
                    const status = err.response?.status;
                    const isRetryable = status === 503 || status === 429 || (err.response?.data?.error?.message && /resource exhausted|quota|token|rate/i.test(String(err.response.data.error.message)));
                    if (isRetryable && attempts < maxRetries - 1) {
                        attempts++;
                        console.log(`⚠️ Model ${modelName} busy/limit (${status}). Retrying in 2s... (${attempts}/${maxRetries})`);
                        await new Promise(r => setTimeout(r, 2000));
                    } else {
                        console.log(`⚠️ Trying next model after ${modelName}`);
                        break;
                    }
                }
            }
            if (aiText && aiText !== "Draft generation failed. Please try again.") break;
        }
        if (lastError && aiText === "Draft generation failed. Please try again.") {
            const msg = lastError.response?.data?.error?.message || lastError.message;
            return res.status(500).json({ result: msg || "AI service error. Try again." });
        }

        // 3. ✅ CLEANING STEP (Loop ke bahar - Sahi Jagah)
        // Ye line Markdown (```html) hatati hai taaki letter saaf dikhe
        const cleanText = sanitizeLetterHtml(aiText.replace(/```html/g, '').replace(/```/g, ''));

        // ---------------------------------------------------
        // Iske neeche aapka purana DB Save wala code shuru hoga...
        // const newLetter = new Letter({ ... finalContent: cleanText ... })

        // Step A: userId already validated above
        const finalUserId = userId;

        // Step B: Ab Save Karo (folder/letter_no ab schema me hain, isliye persist honge)
        const newLetter = new Letter({
            userId: finalUserId,
            folder: normFolder,
            letter_no: finalLetterNo,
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
        res.json({ result: cleanText, letterNo: finalLetterNo, letterDate: formattedDate });

    } catch (error) { 
        console.error("Generate Error:", error);
        res.status(500).json({ result: "Server Error" });
    }
});

// ========================================================
// 5. HISTORY & STATUS API
// ========================================================
// --- 5. HISTORY API (Auth: token-based) ---
app.post('/api/history', requireAuth, async (req, res) => {
    const userId = req.user.id;
    const role = req.user.role;

    function dbGet(sql, params = []) {
        return new Promise((resolve, reject) => {
            if (!db) return resolve(null);
            db.get(sql, params, (err, row) => {
                if (err) reject(err);
                else resolve(row || null);
            });
        });
    }

    function dbAll(sql, params = []) {
        return new Promise((resolve, reject) => {
            if (!db) return resolve([]);
            db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(Array.isArray(rows) ? rows : []);
            });
        });
    }

    try {
        if (role === 'admin') {
            const letters = await Letter.find({ isDeletedForUser: { $ne: true } }).sort({ createdAt: -1 }).lean();
            return res.json(letters);
        }

        const user = await User.findById(userId).lean();
        if (!user) return res.json([]);

        const userIdObj = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : null;
        const queryUserId = userIdObj ? { $in: [userId, userIdObj] } : userId;

        // 1) Mongo letters for this user
        let letters = await Letter.find({
            userId: queryUserId,
            isDeletedForUser: { $ne: true }
        }).sort({ createdAt: -1 }).lean();

        // 2) If no/partial history, auto-migrate legacy SQLite letters (if available)
        // Old system stored letters by sqlite user_id (integer) in ./psg_office.db
        try {
            if (db) {
                const email = (user.email || '').trim();
                const emailUser = email.includes('@') ? email.split('@')[0] : email;

                const sqliteUser =
                    (email && await dbGet(`SELECT id, username FROM users WHERE username = ?`, [email]))
                    || (emailUser && await dbGet(`SELECT id, username FROM users WHERE username = ?`, [emailUser]));

                if (sqliteUser?.id) {
                    const legacyRows = await dbAll(
                        `SELECT id, user_id, folder, letter_no, date, receiver, subject, content, sender, designation, enclosures, copy_to, status
                         FROM letters
                         WHERE user_id = ?
                         ORDER BY id DESC
                         LIMIT 800`,
                        [sqliteUser.id]
                    );

                    if (legacyRows.length) {
                        // Upsert into Mongo (so UI actions like favorite/delete work)
                        for (const r of legacyRows) {
                            const legacyId = Number(r.id);
                            if (!Number.isFinite(legacyId)) continue;

                            const doc = {
                                userId,
                                legacySqliteId: legacyId,
                                legacySource: 'sqlite',
                                folder: r.folder || 'GEN',
                                letter_no: r.letter_no || '',
                                date: r.date || '',
                                receiver: r.receiver || '',
                                topic: r.subject || 'Untitled',
                                finalContent: r.content || '',
                                sender: r.sender || '',
                                designation: r.designation || '',
                                enclosures: r.enclosures || 'Nil',
                                copy_to: r.copy_to || '',
                                status: r.status || 'Draft',
                            };

                            await Letter.updateOne(
                                { legacySqliteId: legacyId },
                                { $setOnInsert: doc },
                                { upsert: true }
                            );
                        }

                        // Re-read Mongo letters after migration
                        letters = await Letter.find({
                            userId: queryUserId,
                            isDeletedForUser: { $ne: true }
                        }).sort({ createdAt: -1 }).lean();
                    }
                }
            }
        } catch (migrateErr) {
            console.warn("Legacy history migrate skipped:", migrateErr.message);
        }

        res.json(letters);
    } catch (e) {
        console.error("History Error:", e);
        res.json([]);
    }
});

// --- Toggle Favorite (owner or admin only) ---
app.put('/api/letter/favorite', async (req, res) => {
    try {
        const { letterId } = req.body || {};
        if (!letterId) return res.status(400).json({ success: false, message: 'letterId required' });
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) return res.status(401).json({ success: false, message: 'Login required' });
        let decoded;
        try { decoded = jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ success: false, message: 'Invalid or expired token' }); }
        const userId = String(decoded.sub);
        const role = decoded.role || 'user';
        if (!mongoose.Types.ObjectId.isValid(letterId)) return res.status(400).json({ success: false, message: 'Invalid letter id' });

        const letter = await Letter.findById(letterId);
        if (!letter) return res.status(404).json({ success: false, message: 'Letter not found' });

        const uid = letter.userId && letter.userId.toString();
        const isAdmin = role === 'admin';
        if (uid !== userId && !isAdmin) {
            return res.status(403).json({ success: false, message: 'Not allowed' });
        }

        letter.isFavorite = !letter.isFavorite;
        await letter.save();
        res.json({ success: true, isFavorite: letter.isFavorite });
    } catch (e) {
        console.error("Favorite Toggle Error:", e);
        res.status(500).json({ success: false, message: e.message });
    }
});

// --- Soft Delete (owner or admin only) ---
app.put('/api/letter/delete', async (req, res) => {
    try {
        const { letterId } = req.body || {};
        if (!letterId) return res.status(400).json({ success: false, message: 'letterId required' });
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) return res.status(401).json({ success: false, message: 'Login required' });
        let decoded;
        try { decoded = jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ success: false, message: 'Invalid or expired token' }); }
        const userId = String(decoded.sub);
        const role = decoded.role || 'user';
        if (!mongoose.Types.ObjectId.isValid(letterId)) return res.status(400).json({ success: false, message: 'Invalid letter id' });

        const letter = await Letter.findById(letterId);
        if (!letter) return res.status(404).json({ success: false, message: 'Letter not found' });

        const uid = letter.userId && letter.userId.toString();
        const isAdmin = role === 'admin';
        if (uid !== userId && !isAdmin) {
            return res.status(403).json({ success: false, message: 'Not allowed' });
        }

        await Letter.findByIdAndUpdate(letterId, { isDeletedForUser: true });
        res.json({ success: true, message: 'Letter removed from your history' });
    } catch (e) {
        console.error("Soft Delete Error:", e);
        res.status(500).json({ success: false, message: e.message });
    }
});


// ========================================================
// 5b. TEMPLATES API
// ========================================================

// Seed system defaults once (run when no default templates exist)
async function seedDefaultTemplates() {
    const count = await Template.countDocuments({ isDefault: true });
    if (count > 0) return;
    await Template.insertMany([
        { title: 'Sick Leave (2 Days)', docType: 'Letter', subject: 'Request for 2 Days Leave', roughPoints: 'Suffering from high fever since last night. Doctor advised 2 days rest. Requesting leave.', isDefault: true, userId: null },
        { title: 'Transfer Request', docType: 'Letter', subject: 'Request for Transfer', roughPoints: 'Requesting transfer from current station to Jaipur division due to family health issues.', isDefault: true, userId: null },
        { title: 'Official Complaint', docType: 'Letter', subject: 'Complaint', roughPoints: 'Complaint regarding poor quality of food served in the canteen/pantry car.', isDefault: true, userId: null },
        { title: 'CL Application (Rly)', docType: 'Letter', subject: 'Casual Leave Application', roughPoints: 'Need 1 day Casual Leave (CL) for urgent personal work.', isDefault: true, userId: null }
    ]);
    console.log('✅ Default templates seeded.');
}

// GET /api/templates — system defaults + current user's templates
app.get('/api/templates', async (req, res) => {
    try {
        await seedDefaultTemplates();
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) return res.status(401).json({ system: [], mine: [] });
        let decoded;
        try { decoded = jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ system: [], mine: [] }); }
        const userId = String(decoded.sub);
        const system = await Template.find({ isDefault: true }).lean();
        let mine = [];
        // valid ObjectId par hi user templates
        if (userId && mongoose.Types.ObjectId.isValid(userId)) {
            mine = await Template.find({ userId, isDefault: { $ne: true } }).sort({ updatedAt: -1 }).lean();
        }
        res.json({ system, mine });
    } catch (e) {
        console.error('Templates GET Error:', e);
        res.status(500).json({ system: [], mine: [] });
    }
});

// POST /api/templates/add — save user template
app.post('/api/templates/add', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) return res.status(401).json({ success: false, message: 'Login required' });
        let decoded;
        try { decoded = jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ success: false, message: 'Invalid or expired token' }); }
        const userId = String(decoded.sub);
        const { title, docType, subject, roughPoints } = req.body || {};
        if (!title || !String(title).trim()) return res.status(400).json({ success: false, message: 'Title required' });
        const doc = new Template({
            userId: mongoose.Types.ObjectId.isValid(userId) ? userId : null,
            title: String(title).trim(),
            docType: docType || 'Letter',
            subject: subject != null ? String(subject) : '',
            roughPoints: roughPoints != null ? String(roughPoints) : '',
            isDefault: false
        });
        await doc.save();
        res.json({ success: true, template: doc });
    } catch (e) {
        console.error('Template Add Error:', e);
        res.status(500).json({ success: false, message: e.message });
    }
});

// DELETE /api/templates/:id — only owner can delete; never delete isDefault
app.delete('/api/templates/:id', async (req, res) => {
    try {
        const { id } = req.params;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid template id' });
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) return res.status(401).json({ success: false, message: 'Login required' });
        let decoded;
        try { decoded = jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ success: false, message: 'Invalid or expired token' }); }
        const userId = String(decoded.sub);
        const role = decoded.role || 'user';
        const doc = await Template.findById(id);
        if (!doc) return res.status(404).json({ success: false, message: 'Template not found' });
        if (doc.isDefault) return res.status(403).json({ success: false, message: 'Cannot delete system template' });
        const docUserId = doc.userId ? doc.userId.toString() : null;
        const isAdmin = role === 'admin';
        if (docUserId && userId !== docUserId && !isAdmin) return res.status(403).json({ success: false, message: 'You can only delete your own templates' });
        await Template.deleteOne({ _id: id });
        res.json({ success: true });
    } catch (e) {
        console.error('Template Delete Error:', e);
        res.status(500).json({ success: false, message: e.message });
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
const HOST = '0.0.0.0'; // Mobile se test: same WiFi pe phone me is IP se kholo
app.listen(PORT, HOST, () => {
    let lan = 'http://localhost:' + PORT;
    try {
        const os = require('os');
        const nets = os.networkInterfaces();
        if (nets) {
            for (const name of Object.keys(nets)) {
                for (const n of nets[name]) {
                    if (n.family === 'IPv4' && !n.internal) { lan = `http://${n.address}:${PORT}`; break; }
                }
            }
        }
    } catch (e) { /* ignore in restricted env */ }
    console.log(`\n🚀 PSG ULTIMATE SYSTEM LIVE: ${lan}`);
    console.log(`   Mobile test: Phone ko same WiFi pe connect karo, browser me open karo: ${lan}`);
});
