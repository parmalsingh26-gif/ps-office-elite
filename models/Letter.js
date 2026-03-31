const mongoose = require('mongoose');

const letterSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
    index: true
  },
  // Legacy migration support (SQLite → Mongo)
  legacySqliteId: { type: Number, index: true, unique: true, sparse: true },
  legacySource: { type: String, default: '' },
  folder: { type: String, default: 'GEN', index: true },
  letter_no: { type: String, default: '', index: true },
  date: { type: String, default: '' },
  receiver: { type: String, default: '' },
  topic: { type: String, required: true },
  finalContent: { type: String, required: true },
  sender: { type: String, default: '' },
  designation: { type: String, default: '' },
  enclosures: { type: String, default: 'Nil' },
  copy_to: { type: String, default: '' },
  status: { type: String, default: 'completed' },
  isFavorite: { type: Boolean, default: false },
  isDeletedForUser: { type: Boolean, default: false },
  generatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('Letter', letterSchema);