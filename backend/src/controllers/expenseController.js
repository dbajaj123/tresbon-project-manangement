const Expense = require('../models/Expense');
const path = require('path');

function expenseFilter(req) {
  const filter = { companyId: req.companyId };
  if (req.user.role === 'employee') filter.employeeId = req.user._id;
  else if (req.query.employeeId) filter.employeeId = req.query.employeeId;
  if (req.query.clientId) filter.clientId = req.query.clientId;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.reimbursementType === 'reimbursable') {
    filter.reimbursementType = { $in: ['reimbursable', null] };
  } else if (req.query.reimbursementType) {
    filter.reimbursementType = req.query.reimbursementType;
  }
  if (req.query.startDate && req.query.endDate) {
    filter.date = { $gte: new Date(req.query.startDate), $lte: new Date(req.query.endDate) };
  }
  return filter;
}

exports.list = async (req, res) => {
  try {
    const expenses = await Expense.find(expenseFilter(req))
      .populate('employeeId', 'name designation')
      .populate('clientId', 'name')
      .populate('approvedBy', 'name')
      .sort({ date: -1 });
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const data = {
      ...req.body,
      companyId: req.companyId,
      employeeId: req.user._id,
    };
    if (req.file) data.billAttachment = req.file.filename;

    const expense = await Expense.create(data);
    res.status(201).json(expense);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!expense) return res.status(404).json({ message: 'Expense not found' });

    // Only owner can edit, and only if still pending
    if (req.user.role === 'employee') {
      if (expense.employeeId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Access denied' });
      }
      if (expense.status !== 'pending') {
        return res.status(400).json({ message: 'Cannot edit a processed expense' });
      }
    }

    Object.assign(expense, req.body);
    if (req.file) expense.billAttachment = req.file.filename;
    await expense.save();
    res.json(expense);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!expense) return res.status(404).json({ message: 'Expense not found' });

    // Only owner can delete, and only if still pending (admins can delete any)
    if (req.user.role === 'employee') {
      if (expense.employeeId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Access denied' });
      }
      if (expense.status !== 'pending') {
        return res.status(400).json({ message: 'Cannot delete a processed expense' });
      }
    }

    await expense.deleteOne();
    res.json({ message: 'Expense deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.approve = async (req, res) => {
  try {
    const { action, rejectionReason } = req.body; // action: 'approve' | 'reject'
    const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!expense) return res.status(404).json({ message: 'Expense not found' });

    if (action === 'approve') {
      expense.status = 'approved';
      expense.approvedBy = req.user._id;
      expense.approvedAt = new Date();
    } else if (action === 'reject') {
      expense.status = 'rejected';
      expense.rejectionReason = rejectionReason || 'Rejected';
    } else {
      return res.status(400).json({ message: 'Invalid action' });
    }
    await expense.save();
    res.json(expense);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Mark an approved expense as reimbursed (or undo it)
exports.markReimbursed = async (req, res) => {
  try {
    const { reimbursed, reimbursementReference } = req.body;
    if (typeof reimbursed !== 'boolean') {
      return res.status(400).json({ message: 'Choose whether to mark or undo reimbursement' });
    }
    const scope = { _id: req.params.id, companyId: req.companyId };
    const filter = { ...scope, status: 'approved', isReimbursed: reimbursed ? { $ne: true } : true };
    if (reimbursed) filter.reimbursementType = { $ne: 'non_reimbursable' };

    const updates = {
      isReimbursed: reimbursed,
      reimbursedAt: reimbursed ? new Date() : null,
      reimbursedBy: reimbursed ? req.user._id : null,
      reimbursementReference: reimbursed ? reimbursementReference ?? null : null,
    };
    const updated = await Expense.findOneAndUpdate(filter, { $set: updates }, { new: true, runValidators: true });
    if (updated) return res.json(updated);

    const expense = await Expense.findOne(scope);
    if (!expense) return res.status(404).json({ message: 'Expense not found' });
    if (expense.status !== 'approved') {
      return res.status(400).json({ message: 'Only approved expenses can be marked as reimbursed' });
    }
    if (reimbursed && expense.reimbursementType === 'non_reimbursable') {
      return res.status(400).json({ message: 'This expense is non-reimbursable' });
    }
    if (Boolean(expense.isReimbursed) === reimbursed) return res.json(expense);
    return res.status(409).json({ message: 'This expense changed. Please refresh and try again.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Totals for a period: submitted, approved, reimbursed
exports.summary = async (req, res) => {
  try {
    const expenses = await Expense.find(expenseFilter(req));

    const totals = expenses.reduce((acc, e) => {
      acc.submittedCount += 1;
      acc.submittedAmount += e.amount;
      if (e.status === 'approved') {
        acc.approvedCount += 1;
        acc.approvedAmount += e.amount;
        if (e.reimbursementType !== 'non_reimbursable') {
          if (e.isReimbursed) {
            acc.reimbursedCount += 1;
            acc.reimbursedAmount += e.amount;
          } else {
            acc.awaitingReimbursementCount += 1;
            acc.awaitingReimbursementAmount += e.amount;
          }
        }
      }
      if (e.status === 'pending') {
        acc.pendingCount += 1;
        acc.pendingAmount += e.amount;
      }
      if (e.status === 'rejected') {
        acc.rejectedCount += 1;
        acc.rejectedAmount += e.amount;
      }
      return acc;
    }, {
      submittedCount: 0, submittedAmount: 0,
      pendingCount: 0, pendingAmount: 0,
      approvedCount: 0, approvedAmount: 0,
      rejectedCount: 0, rejectedAmount: 0,
      reimbursedCount: 0, reimbursedAmount: 0,
      awaitingReimbursementCount: 0, awaitingReimbursementAmount: 0,
    });

    res.json(totals);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getAttachment = async (req, res) => {
  try {
    const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!expense || !expense.billAttachment) return res.status(404).json({ message: 'File not found' });
    const filePath = path.join(__dirname, '../../uploads', expense.billAttachment);
    res.sendFile(filePath);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
