const User = require('../models/User');

// Helper: filter out employees who had already left as of a given reference date.
// Defaults to "now" so existing callers behave exactly as before, but callers that
// care about a specific month (e.g. Scheduler, monthly reports) can pass ?asOf=YYYY-MM-DD
// (or ?month=&year=) so past months still show employees who later left, while future
// months correctly exclude them.
const activeFilter = (asOf) => ({
  $or: [
    { dateOfLeaving: null },
    { dateOfLeaving: { $gt: asOf } },
  ]
});

// Resolve the reference date to check "active" against, from query params.
// Priority: explicit asOf date > month+year (uses END of that month) > now.
const resolveAsOfDate = (query) => {
  if (query.asOf) {
    const d = new Date(query.asOf);
    if (!isNaN(d)) return d;
  }
  if (query.month && query.year) {
    const y = parseInt(query.year, 10);
    const m = parseInt(query.month, 10); // 1-12
    if (!isNaN(y) && !isNaN(m)) {
      // last day of that month, end of day, so an employee who left mid-month
      // still shows for that same month
      return new Date(y, m, 0, 23, 59, 59, 999);
    }
  }
  return new Date();
};

exports.list = async (req, res) => {
  try {
    const filter = { companyId: req.companyId };
    if (req.query.role) filter.role = req.query.role;

    // If fetching employees, exclude those who had left as of the reference date
    // (unless ?includeLeft=true is explicitly requested, e.g. Employees admin page)
    if (req.query.role === 'employee' && req.query.includeLeft !== 'true') {
      const asOf = resolveAsOfDate(req.query);
      // Employees who left on/before the reference date should not be selectable,
      // but a leaving date in the future relative to asOf, or no leaving date, is fine.
      // status:'active' is intentionally NOT enforced here when a specific asOf/month
      // is requested, since "inactive" flips automatically once dateOfLeaving passes
      // today — the historical view should still be governed by the leaving date only.
      if (req.query.asOf || (req.query.month && req.query.year)) {
        Object.assign(filter, activeFilter(asOf));
      } else {
        filter.status = 'active';
        Object.assign(filter, activeFilter(asOf));
      }
    }

    const users = await User.find(filter).select('-password').sort({ name: 1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getOne = async (req, res) => {
  try {
    const user = await User.findOne({ _id: req.params.id, companyId: req.companyId }).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.create = async (req, res) => {
  try {
    const { name, email, password, role, designation, dateOfJoining, dateOfLeaving, qualifications, color } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: 'Missing required fields' });
    const user = await User.create({
      companyId: req.companyId,
      name, email, password,
      role: role || 'employee',
      designation, dateOfJoining, dateOfLeaving, qualifications,
      color: color || '#2563eb',
    });
    res.status(201).json({ ...user.toObject(), password: undefined });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Email already exists' });
    res.status(500).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const { password, ...rest } = req.body;
    const user = await User.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!user) return res.status(404).json({ message: 'User not found' });
    Object.assign(user, rest);
    if (password) user.password = password;
    // If dateOfLeaving is set and in the past, auto-set status to inactive
    if (rest.dateOfLeaving && new Date(rest.dateOfLeaving) < new Date()) {
      user.status = 'inactive';
    }
    await user.save();
    const updated = await User.findById(user._id).select('-password');
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.toggleStatus = async (req, res) => {
  try {
    const user = await User.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.status = user.status === 'active' ? 'inactive' : 'active';
    await user.save();
    res.json({ status: user.status });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
exports.activeFilter = activeFilter;
exports.resolveAsOfDate = resolveAsOfDate;

exports.deleteUser = async (req, res) => {
  try {
    const SchedulerEntry = require('../models/SchedulerEntry');
    const TrainingRecord = require('../models/TrainingRecord');
    const Expense = require('../models/Expense');

    const user = await User.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') return res.status(400).json({ message: 'Cannot delete an admin user' });

    // Cascade delete all employee data
    await SchedulerEntry.deleteMany({ employeeId: user._id, companyId: req.companyId });
    await TrainingRecord.deleteMany({ employeeId: user._id, companyId: req.companyId });
    await Expense.deleteMany({ employeeId: user._id, companyId: req.companyId });
    await user.deleteOne();

    res.json({ message: 'Employee and all associated data deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};