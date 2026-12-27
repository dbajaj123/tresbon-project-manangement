import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Paperclip, Banknote, Undo2 } from 'lucide-react';
import { PageHeader, Modal, FormField, inputCls, selectCls, StatusBadge } from '../../components/ui/index';
import api from '../../api/axios';

export default function ExpensesAdmin() {
  const [expenses, setExpenses] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [clients, setClients] = useState([]);
  const [filters, setFilters] = useState({ employeeId: '', clientId: '', status: '', startDate: '', endDate: '' });
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reimburseModal, setReimburseModal] = useState(null);
  const [reimburseRef, setReimburseRef] = useState('');
  const [savingReimbursement, setSavingReimbursement] = useState(false);
  const [reimbursementError, setReimbursementError] = useState('');
  const [summary, setSummary] = useState(null);

  const load = async () => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => v && params.append(k, v));
    const [{ data }, { data: summaryData }] = await Promise.all([
      api.get(`/expenses?${params}`),
      api.get(`/expenses/summary?${params}`),
    ]);
    setExpenses(data);
    setSummary(summaryData);
  };

  useEffect(() => {
    api.get('/users?role=employee&includeLeft=true').then(r => setEmployees(r.data));
    api.get('/clients').then(r => setClients(r.data));
  }, []);

  useEffect(() => { load(); }, [filters]);

  const handleAction = async (id, action, reason) => {
    await api.patch(`/expenses/${id}/action`, { action, rejectionReason: reason });
    load();
  };

  const handleReimburse = async (id, reimbursed, reference) => {
    setSavingReimbursement(true);
    setReimbursementError('');
    try {
      await api.patch(`/expenses/${id}/reimburse`, { reimbursed, reimbursementReference: reference });
      setReimburseModal(null);
      try {
        await load();
      } catch {
        setReimbursementError('Reimbursement saved. Refresh the page to see the updated expenses.');
      }
    } catch (err) {
      setReimbursementError(err.response?.data?.message || 'Could not update the reimbursement. Please try again.');
    } finally {
      setSavingReimbursement(false);
    }
  };

  const closeReimburseModal = () => {
    if (savingReimbursement) return;
    setReimburseModal(null);
    setReimbursementError('');
  };

  const total = expenses.reduce((a, e) => a + e.amount, 0);

  return (
    <div>
      <PageHeader title="Expenses" subtitle="Review and approve employee expenses" />
      {reimbursementError && !reimburseModal && (
        <p role="alert" className="mb-4 text-sm text-red-600">{reimbursementError}</p>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <select value={filters.employeeId} onChange={e => setFilters({ ...filters, employeeId: e.target.value })} className={selectCls}>
          <option value="">All Employees</option>
          {employees.map(e => <option key={e._id} value={e._id}>{e.name}</option>)}
        </select>
        <select value={filters.clientId} onChange={e => setFilters({ ...filters, clientId: e.target.value })} className={selectCls}>
          <option value="">All Clients</option>
          {clients.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })} className={selectCls}>
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <select value={filters.reimbursementType || ''} onChange={e => setFilters({ ...filters, reimbursementType: e.target.value })} className={selectCls}>
          <option value="">All Reimbursement Types</option>
          <option value="reimbursable">Reimbursable</option>
          <option value="non_reimbursable">Non Reimbursable</option>
        </select>
        <input type="date" value={filters.startDate} onChange={e => setFilters({ ...filters, startDate: e.target.value })} className={inputCls} placeholder="From" />
        <input type="date" value={filters.endDate} onChange={e => setFilters({ ...filters, endDate: e.target.value })} className={inputCls} placeholder="To" />
      </div>

      {/* Period summary: submitted / approved / reimbursed */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
            <div className="text-xs text-gray-400 mb-1">Total Claims Submitted</div>
            <div className="text-lg font-bold">₹{summary.submittedAmount.toLocaleString()}</div>
            <div className="text-xs text-gray-400">{summary.submittedCount} claim(s)</div>
          </div>
          <div className="bg-green-50 rounded-xl p-4 border border-gray-100">
            <div className="text-xs text-gray-400 mb-1">Approved for Period</div>
            <div className="text-lg font-bold">₹{summary.approvedAmount.toLocaleString()}</div>
            <div className="text-xs text-gray-400">{summary.approvedCount} claim(s)</div>
          </div>
          <div className="bg-blue-50 rounded-xl p-4 border border-gray-100">
            <div className="text-xs text-gray-400 mb-1">Reimbursed for Period</div>
            <div className="text-lg font-bold">₹{summary.reimbursedAmount.toLocaleString()}</div>
            <div className="text-xs text-gray-400">{summary.reimbursedCount} claim(s)</div>
          </div>
          <div className="bg-yellow-50 rounded-xl p-4 border border-gray-100">
            <div className="text-xs text-gray-400 mb-1">Awaiting Reimbursement</div>
            <div className="text-lg font-bold">₹{summary.awaitingReimbursementAmount.toLocaleString()}</div>
            <div className="text-xs text-gray-400">{summary.awaitingReimbursementCount} claim(s)</div>
          </div>
        </div>
      )}

      {/* Summary */}
      <div className="bg-primary-50 border border-primary-100 rounded-xl px-5 py-3 mb-4 flex items-center justify-between">
        <span className="text-sm text-primary-700">{expenses.length} expense(s) found</span>
        <span className="font-semibold text-primary-900">Total claims: ₹{total.toLocaleString()}</span>
      </div>

      {/* Table */}
      <div role="region" aria-label="Expense claims table" tabIndex={0}
        className="max-w-full overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm focus-visible:outline focus-visible:outline-primary-600">
        <table className="w-full min-w-[64rem] text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              {['Employee', 'Amount', 'Payment', 'Status', 'Date', 'Client', 'Type', 'Reimbursement', 'Description', 'Bill', 'Actions'].map(h => (
                <th key={h} scope="col" className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {expenses.map(e => (
              <tr key={e._id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{e.employeeId?.name}</td>
                <td className="whitespace-nowrap px-4 py-3 font-medium">₹{e.amount.toLocaleString()}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  {e.status === 'approved' && e.reimbursementType !== 'non_reimbursable' ? (
                    e.isReimbursed ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-green-600">
                          Paid{e.reimbursedAt && ` · ${new Date(e.reimbursedAt).toLocaleDateString()}`}
                        </span>
                        <button onClick={() => handleReimburse(e._id, false)} title="Undo payment" aria-label="Undo payment" disabled={savingReimbursement}
                          className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded">
                          <Undo2 size={13} />
                        </button>
                      </div>
                    ) : (
                      <button disabled={savingReimbursement} onClick={() => {
                        setReimburseModal(e);
                        setReimburseRef('');
                        setReimbursementError('');
                      }}
                        className="flex items-center gap-1.5 rounded-md bg-primary-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-60">
                        <Banknote size={14} /> Mark as Paid
                      </button>
                    )
                  ) : (
                    <span className="text-xs text-gray-300">—</span>
                  )}
                </td>
                <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-gray-600">{new Date(e.date).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-gray-600">{e.clientId?.name || '-'}</td>
                <td className="px-4 py-3 text-gray-600 capitalize">{e.type.replace('_', ' ')}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${e.reimbursementType === 'non_reimbursable' ? 'bg-gray-100 text-gray-500' : 'bg-blue-50 text-blue-600'}`}>
                    {e.reimbursementType === 'non_reimbursable' ? 'Non Reimb.' : 'Reimbursable'}
                  </span>
                </td>
                <td className="max-w-xs break-words px-4 py-3 text-gray-600">{e.description || '-'}</td>
                <td className="px-4 py-3">
                  {e.billAttachment ? (
                    <a href={`/uploads/${e.billAttachment}`} target="_blank" rel="noreferrer"
                      className="text-primary-600 hover:text-primary-700 flex items-center gap-1">
                      <Paperclip size={14} /> View
                    </a>
                  ) : <span className="text-gray-300">—</span>}
                </td>
                <td className="px-4 py-3">
                  {e.status === 'pending' && (
                    <div className="flex gap-1">
                      <button onClick={() => handleAction(e._id, 'approve')}
                        className="p-1.5 text-green-500 hover:bg-green-50 rounded" title="Approve">
                        <CheckCircle2 size={16} />
                      </button>
                      <button onClick={() => { setRejectModal(e._id); setRejectReason(''); }}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded" title="Reject">
                        <XCircle size={16} />
                      </button>
                    </div>
                  )}
                  {e.status === 'rejected' && e.rejectionReason && (
                    <span className="text-xs text-gray-400">{e.rejectionReason}</span>
                  )}
                </td>
              </tr>
            ))}
            {expenses.length === 0 && (
              <tr><td colSpan={11} className="px-4 py-8 text-center text-gray-400">No expenses found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Reject Modal */}
      <Modal open={!!rejectModal} onClose={() => setRejectModal(null)} title="Reject Expense" size="sm">
        <div className="space-y-4">
          <FormField label="Reason for rejection">
            <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3} className={inputCls} placeholder="Optional reason..." />
          </FormField>
          <div className="flex justify-end gap-3">
            <button onClick={() => setRejectModal(null)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
            <button onClick={() => { handleAction(rejectModal, 'reject', rejectReason); setRejectModal(null); }}
              className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">
              Reject
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={!!reimburseModal} onClose={closeReimburseModal} title="Mark as Paid" size="sm">
        <div className="space-y-4">
          {reimburseModal && (
            <p className="text-sm text-gray-600">
              This will deduct ₹{reimburseModal.amount.toLocaleString()} from the amount awaiting reimbursement.
            </p>
          )}
          <FormField label="Payment reference (optional)">
            <input value={reimburseRef} onChange={e => setReimburseRef(e.target.value)} disabled={savingReimbursement} className={inputCls} placeholder="e.g. UTR / cheque number" />
          </FormField>
          {reimbursementError && <p role="alert" className="text-sm text-red-600">{reimbursementError}</p>}
          <div className="flex justify-end gap-3">
            <button onClick={closeReimburseModal} disabled={savingReimbursement} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
            <button onClick={() => handleReimburse(reimburseModal._id, true, reimburseRef)} disabled={savingReimbursement}
              className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-60">
              {savingReimbursement ? 'Saving…' : 'Confirm Payment'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
