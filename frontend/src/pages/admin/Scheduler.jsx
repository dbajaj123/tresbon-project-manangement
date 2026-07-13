import { useEffect, useState, useCallback } from 'react';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay, startOfMonth, endOfMonth } from 'date-fns';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { Modal, FormField, selectCls, inputCls } from '../../components/ui/index';
import api from '../../api/axios';

const localizer = dateFnsLocalizer({ format, parse, startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 1 }), getDay, locales: {} });

const WORK_TYPES = [
  { value: 'on_site', label: 'On Site', color: '#2563eb' },
  { value: 'from_office', label: 'From Office', color: '#16a34a' },
  { value: 'online', label: 'Online', color: '#9333ea' },
  { value: 'misc', label: 'Misc Work', color: '#d97706' },
];

const getWorkTypeColor = (workType, empColor) => {
  const wt = WORK_TYPES.find(w => w.value === workType);
  return wt ? wt.color : empColor || '#2563eb';
};

export default function Scheduler() {
  const [events, setEvents] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [clients, setClients] = useState([]);
  const [modal, setModal] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [form, setForm] = useState({ date: '', employeeId: '', clientId: '', clientStandardId: '', stageId: '', workType: 'on_site', notes: '' });
  const [clientStandards, setClientStandards] = useState([]);
  const [stages, setStages] = useState([]);
  const [saving, setSaving] = useState(false);
  const [warning, setWarning] = useState('');

  useEffect(() => {
    api.get('/clients').then(r => setClients(r.data.filter(c => c.status === 'active')));
  }, []);

  // Employees who were active during the viewed month — so an employee who left
  // mid-month still appears for that month and earlier ones, but not later months.
  const loadEmployeesForMonth = useCallback(async (date) => {
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const { data } = await api.get(`/users?role=employee&month=${month}&year=${year}`);
    setEmployees(data);
  }, []);

  const loadEvents = useCallback(async (date) => {
    const start = format(startOfMonth(date), 'yyyy-MM-dd');
    const end = format(endOfMonth(date), 'yyyy-MM-dd');
    const { data } = await api.get(`/scheduler?startDate=${start}&endDate=${end}`);
    setEvents(data.map(e => ({
      id: e._id,
      title: `${e.employeeId?.name} — ${e.clientId?.name}${e.stageId?.name ? ` (${e.stageId.name})` : ''}`,
      start: new Date(e.date),
      end: new Date(e.date),
      resource: e,
      employeeId: e.employeeId?._id,
      employeeColor: e.employeeId?.color || '#2563eb',
      workType: e.workType,
    })));
  }, []);

  useEffect(() => {
    loadEvents(currentDate);
    loadEmployeesForMonth(currentDate);
  }, [currentDate, loadEvents, loadEmployeesForMonth]);

  const onClientChange = async (clientId) => {
    setForm(f => ({ ...f, clientId, clientStandardId: '', stageId: '' }));
    if (!clientId) return setClientStandards([]);
    const { data } = await api.get(`/clients/${clientId}`);
    setClientStandards(data.standards || []);
  };

  const onStandardChange = (csId) => {
    setForm(f => ({ ...f, clientStandardId: csId, stageId: '' }));
    const cs = clientStandards.find(s => s._id === csId);
    setStages(cs?.stages || []);
  };

  const openNew = (slotInfo) => {
    const date = slotInfo?.start || new Date();
    setForm({ date: format(date, 'yyyy-MM-dd'), employeeId: '', clientId: '', clientStandardId: '', stageId: '', workType: 'on_site', notes: '' });
    setClientStandards([]); setStages([]); setWarning(''); setSelectedEvent(null); setModal(true);
  };

  const openEdit = (event) => {
    setSelectedEvent(event);
    const r = event.resource;
    setForm({ date: format(new Date(r.date), 'yyyy-MM-dd'), employeeId: r.employeeId?._id, clientId: r.clientId?._id, clientStandardId: r.clientStandardId, stageId: r.stageId?._id, workType: r.workType || 'on_site', notes: r.notes || '' });
    api.get(`/clients/${r.clientId?._id}`).then(res => {
      const stds = res.data.standards || [];
      setClientStandards(stds);
      const cs = stds.find(s => s._id === r.clientStandardId);
      setStages(cs?.stages || []);
    });
    setWarning(''); setModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (selectedEvent) {
        await api.put(`/scheduler/${selectedEvent.id}`, form);
        setModal(false);
      } else {
        const res = await api.post('/scheduler', form);
        if (res.data.warning) setWarning(res.data.warning);
        else setModal(false);
      }
      loadEvents(currentDate);
    } catch (err) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!selectedEvent) return;
    await api.delete(`/scheduler/${selectedEvent.id}`);
    setSelectedEvent(null); setModal(false); loadEvents(currentDate);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">Scheduler</h1>
          <p className="text-sm text-gray-500">Click any date to assign an employee</p>
        </div>
        <button onClick={() => openNew(null)} className="bg-primary-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary-700">
          + New Assignment
        </button>
      </div>

      {/* Employee legend */}
      {employees.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-4 py-3 mb-3 flex flex-wrap gap-3">
          {employees.map(e => (
            <div key={e._id} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full border border-gray-200" style={{ backgroundColor: e.color || '#2563eb' }} />
              <span className="text-xs text-gray-600">{e.name}</span>
            </div>
          ))}
        </div>
      )}

      {/* Work type legend */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-4 py-3 mb-4 flex flex-wrap gap-4">
        <span className="text-xs text-gray-400 font-medium mr-1">Work type:</span>
        {WORK_TYPES.map(wt => (
          <div key={wt.value} className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded" style={{ backgroundColor: wt.color }} />
            <span className="text-xs text-gray-600">{wt.label}</span>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-2" style={{ height: 800 }}>
        <style>{`
          .rbc-month-row { min-height: 140px !important; }
          .rbc-event { margin-bottom: 1px !important; padding: 1px 4px !important; font-size: 11px !important; }
          .rbc-show-more { display: none !important; }
          .rbc-row-segment { padding: 0 1px !important; }
        `}</style>
        <Calendar
          localizer={localizer}
          events={events}
          startAccessor="start"
          endAccessor="end"
          onSelectSlot={openNew}
          selectable
          onSelectEvent={openEdit}
          onNavigate={(date) => setCurrentDate(date)}
          popup={false}
          eventPropGetter={(event) => ({
            style: {
              backgroundColor: getWorkTypeColor(event.workType, event.employeeColor),
              borderRadius: '3px',
              fontSize: '11px',
              border: 'none',
              padding: '1px 4px',
            }
          })}
        />
      </div>

      <Modal open={modal} onClose={() => { setModal(false); setSelectedEvent(null); setWarning(''); }}
        title={selectedEvent ? 'Edit Assignment' : 'New Assignment'}>
        {warning && <div className="bg-yellow-50 text-yellow-700 text-sm rounded-lg px-4 py-2 mb-4">{warning}</div>}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Date" required>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Employee" required>
              <select value={form.employeeId} onChange={e => setForm({ ...form, employeeId: e.target.value })} className={selectCls}>
                <option value="">Select employee...</option>
                {employees.map(e => <option key={e._id} value={e._id}>{e.name}</option>)}
                {selectedEvent && form.employeeId && !employees.some(e => e._id === form.employeeId) && (
                  <option value={form.employeeId}>{selectedEvent.resource?.employeeId?.name || 'Former employee'}</option>
                )}
              </select>
            </FormField>
          </div>
          <FormField label="Client" required>
            <select value={form.clientId} onChange={e => onClientChange(e.target.value)} className={selectCls}>
              <option value="">Select client...</option>
              {clients.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </FormField>
          {clientStandards.length > 0 && (
            <FormField label="Standard">
              <select value={form.clientStandardId} onChange={e => onStandardChange(e.target.value)} className={selectCls}>
                <option value="">Select standard...</option>
                {clientStandards.map(cs => <option key={cs._id} value={cs._id}>{cs.standardId?.name}</option>)}
              </select>
            </FormField>
          )}
          {stages.length > 0 && (
            <FormField label="Stage">
              <select value={form.stageId} onChange={e => setForm({ ...form, stageId: e.target.value })} className={selectCls}>
                <option value="">Select stage...</option>
                {stages.map(s => <option key={s._id} value={s.stageId?._id}>{s.stageId?.name}</option>)}
              </select>
            </FormField>
          )}
          <FormField label="Work Type" required>
            <div className="grid grid-cols-2 gap-2">
              {WORK_TYPES.map(wt => (
                <button key={wt.value} type="button"
                  onClick={() => setForm({ ...form, workType: wt.value })}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${
                    form.workType === wt.value ? 'border-2 font-medium' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                  style={form.workType === wt.value ? { borderColor: wt.color, color: wt.color, backgroundColor: `${wt.color}10` } : {}}>
                  <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: wt.color }} />
                  {wt.label}
                </button>
              ))}
            </div>
          </FormField>
          <FormField label="Notes">
            <input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} className={inputCls} />
          </FormField>
          <div className="flex justify-between items-center pt-2">
            {selectedEvent ? <button onClick={handleDelete} className="text-sm text-red-500 hover:text-red-700">Delete</button> : <span />}
            <div className="flex gap-3">
              <button onClick={() => { setModal(false); setSelectedEvent(null); }} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
              <button onClick={handleSave} disabled={saving || !form.date || !form.employeeId || !form.clientId}
                className="px-4 py-2 text-sm bg-primary-600 text-white rounded-lg disabled:opacity-50">
                {saving ? 'Saving...' : selectedEvent ? 'Update' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}