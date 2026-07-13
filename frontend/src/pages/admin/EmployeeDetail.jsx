import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, GraduationCap, Pencil, Trash2, FileText } from 'lucide-react';
import { Modal, FormField, inputCls, StatusBadge, Confirm } from '../../components/ui/index';
import api from '../../api/axios';

const emptyTrainingForm = { subject: '', duration: '', date: '', trainerName: '', certificateIssued: false, expiryDate: '' };

export default function EmployeeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [employee, setEmployee] = useState(null);
  const [trainings, setTrainings] = useState([]);
  const [trainingModal, setTrainingModal] = useState(false);
  const [editTrainingId, setEditTrainingId] = useState(null);
  const [form, setForm] = useState(emptyTrainingForm);
  const [certFile, setCertFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTrainingId, setDeleteTrainingId] = useState(null);

  const load = async () => {
    const [empRes, trainRes] = await Promise.all([
      api.get(`/users/${id}`),
      api.get(`/training?employeeId=${id}`),
    ]);
    setEmployee(empRes.data);
    setTrainings(trainRes.data);
  };
  useEffect(() => { load(); }, [id]);

  const handleToggle = async () => {
    await api.patch(`/users/${id}/toggle-status`);
    load();
  };

  const openNewTraining = () => {
    setEditTrainingId(null);
    setForm(emptyTrainingForm);
    setCertFile(null);
    setTrainingModal(true);
  };

  const openEditTraining = (t) => {
    setEditTrainingId(t._id);
    setForm({
      subject: t.subject,
      duration: t.duration || '',
      date: t.date?.split('T')[0] || '',
      trainerName: t.trainerName || '',
      certificateIssued: !!t.certificateIssued,
      expiryDate: t.expiryDate?.split('T')[0] || '',
    });
    setCertFile(null);
    setTrainingModal(true);
  };

  const saveTraining = async () => {
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v === '' || v == null) return;
        fd.append(k, typeof v === 'boolean' ? String(v) : v);
      });
      fd.append('employeeId', id);
      if (certFile) fd.append('certificate', certFile);

      if (editTrainingId) {
        await api.put(`/training/${editTrainingId}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      } else {
        await api.post('/training', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      setTrainingModal(false);
      setForm(emptyTrainingForm);
      setCertFile(null);
      setEditTrainingId(null);
      load();
    } catch (err) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const handleDeleteTraining = async () => {
    try {
      await api.delete(`/training/${deleteTrainingId}`);
      setDeleteTrainingId(null);
      load();
    } catch (err) { alert(err.response?.data?.message || 'Error'); }
  };

  if (!employee) return <div className="py-20 text-center text-gray-400">Loading...</div>;

  return (
    <div>
      <button onClick={() => navigate('/admin/employees')}
        className="flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-4 text-sm">
        <ArrowLeft size={16} /> Back to Employees
      </button>

      {/* Profile card */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 mb-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">{employee.name}</h1>
            <p className="text-gray-500 text-sm mt-1">{employee.designation || 'No designation'} • {employee.email}</p>
            {employee.dateOfJoining && (
              <p className="text-gray-400 text-xs mt-1">Joined: {new Date(employee.dateOfJoining).toLocaleDateString()}</p>
            )}
            {employee.qualifications && (
              <p className="text-gray-400 text-xs mt-1">Qualifications: {employee.qualifications}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={employee.status} />
            <button onClick={handleToggle}
              className="text-sm border border-gray-200 px-3 py-1.5 rounded-lg hover:bg-gray-50">
              {employee.status === 'active' ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        </div>
      </div>

      {/* Training Records */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <GraduationCap size={20} /> Training Records
        </h2>
        <button onClick={openNewTraining}
          className="flex items-center gap-2 bg-primary-600 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-primary-700">
          <Plus size={14} /> Add Training
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              {['Subject', 'Date', 'Duration', 'Trainer', 'Certificate', 'Expiry', ''].map(h => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {trainings.map(t => (
              <tr key={t._id}>
                <td className="px-4 py-3 font-medium">{t.subject}</td>
                <td className="px-4 py-3 text-gray-600">{new Date(t.date).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-gray-600">{t.duration || '-'}</td>
                <td className="px-4 py-3 text-gray-600">{t.trainerName || '-'}</td>
                <td className="px-4 py-3">
                  {t.certificateFile ? (
                    <a href={`/uploads/${t.certificateFile}`} target="_blank" rel="noreferrer"
                      className="text-xs font-medium text-primary-600 hover:text-primary-700 flex items-center gap-1">
                      <FileText size={13} /> View Certificate
                    </a>
                  ) : (
                    <span className={`text-xs font-medium ${t.certificateIssued ? 'text-green-600' : 'text-gray-400'}`}>
                      {t.certificateIssued ? 'Issued (no file)' : 'No'}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">{t.expiryDate ? new Date(t.expiryDate).toLocaleDateString() : '-'}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => openEditTraining(t)} className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded">
                      <Pencil size={13} />
                    </button>
                    <button onClick={() => setDeleteTrainingId(t._id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded">
                      <Trash2 size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {trainings.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No training records</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={trainingModal} onClose={() => setTrainingModal(false)} title={editTrainingId ? 'Edit Training Record' : 'Add Training Record'}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Subject" required>
              <input value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Date" required>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Duration">
              <input placeholder="e.g. 2 days" value={form.duration} onChange={e => setForm({ ...form, duration: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Trainer Name">
              <input value={form.trainerName} onChange={e => setForm({ ...form, trainerName: e.target.value })} className={inputCls} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Certificate Issued">
              <div className="flex items-center gap-2 mt-2">
                <input type="checkbox" checked={form.certificateIssued}
                  onChange={e => setForm({ ...form, certificateIssued: e.target.checked })} className="rounded" />
                <span className="text-sm text-gray-600">Certificate issued</span>
              </div>
            </FormField>
            {form.certificateIssued && (
              <FormField label="Expiry Date">
                <input type="date" value={form.expiryDate} onChange={e => setForm({ ...form, expiryDate: e.target.value })} className={inputCls} />
              </FormField>
            )}
          </div>
          {form.certificateIssued && (
            <FormField label="Certificate File (PDF/Image)">
              <input type="file" accept=".pdf,.jpg,.jpeg,.png"
                onChange={e => setCertFile(e.target.files[0])}
                className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100" />
              <p className="text-xs text-gray-400 mt-1">
                Upload the certificate here to get a "View Certificate" link on this employee's training record.
                {editTrainingId && ' Leave blank to keep the existing file.'}
              </p>
            </FormField>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setTrainingModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
            <button onClick={saveTraining} disabled={saving || !form.subject || !form.date}
              className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg disabled:opacity-50">
              {saving ? 'Saving...' : editTrainingId ? 'Save Changes' : 'Save'}
            </button>
          </div>
        </div>
      </Modal>

      <Confirm
        open={!!deleteTrainingId}
        message="Delete this training record? This cannot be undone."
        onConfirm={handleDeleteTraining}
        onCancel={() => setDeleteTrainingId(null)}
      />
    </div>
  );
}
