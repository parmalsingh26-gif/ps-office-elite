const mongoose = require('mongoose');

const letterSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true,
    index: true 
  },
  topic: { type: String, required: true },
  finalContent: { type: String, required: true },
  status: { type: String, default: 'completed' },
  generatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('Letter', letterSchema);