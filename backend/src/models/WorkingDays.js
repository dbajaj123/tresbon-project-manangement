const mongoose = require('mongoose');

const workingDaysSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  year: { type: Number, required: true },
  month: { type: Number, required: true, min: 1, max: 12 }, // 1-12
  totalWorkingDays: { type: Number, required: true },
  notes: { type: String, trim: true }, // e.g. "Diwali holiday removed 2 days"
}, { timestamps: true });

workingDaysSchema.index({ companyId: 1, year: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('WorkingDays', workingDaysSchema);