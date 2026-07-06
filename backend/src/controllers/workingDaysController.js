const WorkingDays = require('../models/WorkingDays');

// Helper: default Mon-Fri count if not set
function defaultWorkingDays(year, month) {
  const daysInMonth = new Date(year, month, 0).getDate();
  let count = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const day = new Date(year, month - 1, d).getDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

exports.get = async (req, res) => {
  try {
    const { year, month } = req.query;
    const record = await WorkingDays.findOne({ companyId: req.companyId, year: +year, month: +month });
    const def = defaultWorkingDays(+year, +month);
    if (record) {
      res.json({ ...record.toObject(), isDefault: false, defaultValue: def });
    } else {
      res.json({ year: +year, month: +month, totalWorkingDays: def, isDefault: true, defaultValue: def });
    }
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.set = async (req, res) => {
  try {
    const { year, month, totalWorkingDays, notes } = req.body;
    if (!year || !month || totalWorkingDays === undefined) {
      return res.status(400).json({ message: 'year, month, totalWorkingDays required' });
    }
    const record = await WorkingDays.findOneAndUpdate(
      { companyId: req.companyId, year: +year, month: +month },
      { totalWorkingDays: +totalWorkingDays, notes },
      { upsert: true, new: true }
    );
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.listYear = async (req, res) => {
  try {
    const { year } = req.query;
    const records = await WorkingDays.find({ companyId: req.companyId, year: +year });
    // Build full 12-month list
    const result = [];
    for (let m = 1; m <= 12; m++) {
      const found = records.find(r => r.month === m);
      const def = defaultWorkingDays(+year, m);
      result.push(found
        ? { ...found.toObject(), isDefault: false, defaultValue: def }
        : { year: +year, month: m, totalWorkingDays: def, isDefault: true, defaultValue: def, notes: '' }
      );
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};