const https = require('https');

// 👇 APNI NAYI KEY YAHAN PASTE KAREIN (Quotes ke andar)
const API_KEY = "AIzaSyDWsKyuNme_en8ouFwynwc4jpeW-bCetYE"; 

const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${API_KEY}`;

console.log("🔍 Checking Models...");

https.get(url, (res) => {
    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => {
        try {
            const json = JSON.parse(data);
            if(json.error) {
                console.log("\n❌ Error:", json.error.message);
            } else {
                console.log("\n✅ YE RAHE AAPKE AVAILABLE MODELS:");
                console.log("----------------------------------");
                json.models.forEach(m => {
                    // Sirf text generate karne wale models
                    if(m.supportedGenerationMethods.includes("generateContent")) {
                        console.log(`👉 ${m.name.replace("models/", "")}`);
                    }
                });
                console.log("----------------------------------");
            }
        } catch (e) { console.log("Parsing Error:", e.message); }
    });
}).on("error", (err) => {
    console.log("Connection Error: " + err.message);
});