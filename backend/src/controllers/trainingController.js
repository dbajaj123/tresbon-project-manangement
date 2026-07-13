const TrainingRecord = require('../models/TrainingRecord');

exports.list = async (req, res) => {
  try {
    const filter = { companyId: req.companyId };
    if (req.query.employeeId) filter.employeeId = req.query.employeeId;
    // Employees see only their own
    if (req.user.role === 'employee') filter.employeeId = req.user._id;

    const records = await TrainingRecord.find(filter)
      .populate('employeeId', 'name designation')
      .sort({ date: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const data = { ...req.body, companyId: req.companyId };
    if (req.file) data.certificateFile = req.file.filename;
    const record = await TrainingRecord.create(data);
    res.status(201).json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const record = await TrainingRecord.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!record) return res.status(404).json({ message: 'Record not found' });
    Object.assign(record, req.body);
    if (req.file) record.certificateFile = req.file.filename;
    await record.save();
    res.json(record);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getCertificate = async (req, res) => {
  try {
    const path = require('path');
    const record = await TrainingRecord.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!record || !record.certificateFile) return res.status(404).json({ message: 'Certificate not found' });
    const filePath = path.join(__dirname, '../../uploads', record.certificateFile);
    res.sendFile(filePath);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    await TrainingRecord.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
