require('dotenv').config();
const axios = require('axios');

async function testStandardModel() {
    console.log("Testing Gemini 1.5 Flash (Standard)...");
    const key = process.env.API_KEY;
    // Yahan hum zabardasti 1.5-flash maang rahe hain
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`;

    try {
        const response = await axios.post(url, {
            contents: [{ parts: [{ text: "Hello, are you working?" }] }]
        });
        console.log("\n✅ SUCCESS! Gemini 1.5 Flash chal raha hai!");
        console.log("Response:", response.data.candidates[0].content.parts[0].text);
        console.log("\n>>> Iska matlab hum index.js mein bas naam badal dein toh kaam ho jayega.");
    } catch (error) {
        console.log("\n❌ FAIL: 1.5 bhi nahi chala.");
        console.log("Error:", error.response ? error.response.data : error.message);
    }
}

testStandardModel();