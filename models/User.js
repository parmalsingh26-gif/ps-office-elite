const mongoose = require('mongoose');

// User ki profile ka dhancha (Schema)
const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true // Ek email se ek hi account banega (Ye Zaroori Hai)
    },
    photo: {
        type: String // Google wali profile photo
    },
    googleId: {
        type: String 
        // Note: Yaha se 'unique: true' hataya hai taaki jo log 
        // Email se account banayein (bina Google), unhe error na aaye.
    },
    // 👇 NAYA FEATURE: Mobile Number
    mobile: {
        type: String,
        default: '' 
    },
    role: {
        type: String,
        default: 'user', // by default sab 'user' honge
        enum: ['user', 'admin'] // sirf ye do hi role ho sakte hain
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});


module.exports = mongoose.model('User', userSchema);