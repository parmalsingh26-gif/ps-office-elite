require('dotenv').config();
const axios = require('axios');

async function checkAvailableModels() {
    const key = process.env.API_KEY;
    console.log("🔍 Nayi Key Check kar raha hoon...");
    
    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
        const response = await axios.get(url);
        
        console.log("\n✅ AVAILABLE MODELS (Jo pakka chalenge):");
        console.log("-----------------------------------------");
        response.data.models.forEach(model => {
            // Sirf wahi dikha raha hu jo 'generateContent' support karte hain
            if(model.supportedGenerationMethods.includes("generateContent")) {
                console.log(`👉 ${model.name.replace("models/", "")}`);
            }
        });
        console.log("-----------------------------------------");
        
    } catch (error) {
        console.error("❌ Error:", error.response ? error.response.data : error.message);
    }
}

checkAvailableModels();