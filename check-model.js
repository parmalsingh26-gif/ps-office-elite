require('dotenv').config();

// सीधे Google की लिस्ट चेक करने का कोड
async function getAvailableModels() {
    const apiKey = process.env.GEMINI_API_KEY;
    
    if (!apiKey) {
        console.error("❌ Error: .env फाइल में API Key नहीं मिली!");
        return;
    }

    console.log("⏳ Google से पूछ रहा हूँ कि कौनसे मॉडल्स उपलब्ध हैं...");
    
    // यह Google का "Menu Card" वाला लिंक है
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.error) {
            console.error("❌ Google Error:", data.error.message);
            return;
        }

        console.log("\n✅ आपके लिए ये मॉडल्स खुले हैं (Available List):");
        console.log("================================================");

        // सिर्फ वो मॉडल दिखाओ जो टेक्स्ट लिख सकते हैं
        const list = data.models.filter(m => m.supportedGenerationMethods.includes("generateContent"));

        list.forEach(model => {
            // मॉडल का साफ नाम दिखाओ (जैसे: gemini-1.5-flash)
            console.log(`🔹 ${model.name.replace("models/", "")}`);
        });

        console.log("================================================");
        console.log("👉 ऊपर लिस्ट में से जो नाम सबसे अच्छा लगे, वही test.js में डालें।");

    } catch (error) {
        console.error("❌ नेटवर्क एरर:", error.message);
    }
}

getAvailableModels();