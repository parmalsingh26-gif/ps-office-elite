// 1. .env फाइल से चाबी लोड करें
require('dotenv').config();

// 2. Google AI लाइब्रेरी मंगाएं
const { GoogleGenerativeAI } = require("@google/generative-ai");

// 3. चाबी उठाएं (सीधे .env से)
const apiKey = process.env.GEMINI_API_KEY;

// सुरक्षा चेक: अगर चाबी नहीं मिली तो बता दो
if (!apiKey) {
    console.error("❌ ERROR: API Key नहीं मिली! कृपया .env फाइल चेक करें।");
    process.exit(1);
}

// 4. AI सेट करें
const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });

async function testConnection() {
    try {
        console.log("⏳ Testing connection with New API Key...");
        
        // एक छोटा सा सवाल पूछकर टेस्ट करें
        const prompt = "Just say 'Connection Successful' if you can read this.";
        
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();
        
        console.log("------------------------------------------------");
        console.log("✅ SUCCESS! आपकी नई Key एकदम सही काम कर रही है।");
        console.log("🤖 AI Jawab:", text.trim());
        console.log("------------------------------------------------");

    } catch (error) {
        console.error("❌ FAILED: Key काम नहीं कर रही है।");
        console.error("Error Details:", error.message);
    }
}

testConnection();