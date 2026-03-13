const mongoose = require('mongoose');

const templateSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    title: { type: String, required: true },
    docType: { type: String, default: 'Letter' },
    subject: { type: String, default: '' },
    roughPoints: { type: String, default: '' },
    isDefault: { type: Boolean, default: false }
}, { timestamps: true });

templateSchema.index({ userId: 1 });
templateSchema.index({ isDefault: 1 });

module.exports = mongoose.model('Template', templateSchema);
