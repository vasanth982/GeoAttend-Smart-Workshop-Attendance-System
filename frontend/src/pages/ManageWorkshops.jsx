import { useEffect, useState } from 'react';
import { MapPin, Pencil, Plus, Trash2, UserPlus, Users, X } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { CONVOCATION_HALL } from '../constants/geofence';

const emptyForm = {
  title: '',
  description: '',
  workshop_date: '',
  start_time: '09:00',
  end_time: '12:00',
  attendance_start_time: '',
  attendance_end_time: '',
  venue_name: 'College Convocation Hall',
  registration_status: 'OPEN',
};

export default function ManageWorkshops() {
  const [rows, setRows] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [participantsWorkshop, setParticipantsWorkshop] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [participantLoading, setParticipantLoading] = useState(false);
  const [studentId, setStudentId] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/workshops');
      setRows(response.data);
    } catch (loadError) {
      const message = loadError.response?.data?.message || 'Unable to load workshops.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setField = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const startCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  };

  const edit = (workshop) => {
    setForm({
      ...emptyForm,
      ...workshop,
      workshop_date: String(workshop.workshop_date || '').slice(0, 10),
      attendance_start_time: workshop.attendance_start_time?.slice(0, 16) || '',
      attendance_end_time: workshop.attendance_end_time?.slice(0, 16) || '',
    });
    setEditingId(workshop.id);
    setShowForm(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/workshops/${editingId}`, form);
        toast.success('Workshop updated.');
      } else {
        const response = await api.post('/workshops', form);
        toast.success(response.data.message || 'Workshop created.');
      }
      setShowForm(false);
      setEditingId(null);
      await load();
    } catch (saveError) {
      toast.error(saveError.response?.data?.message || 'Unable to save workshop.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (workshop) => {
    if (!window.confirm(`Delete "${workshop.title}"? Workshops with history cannot be deleted.`)) return;
    try {
      await api.delete(`/workshops/${workshop.id}`);
      toast.success('Workshop deleted.');
      await load();
    } catch (removeError) {
      toast.error(removeError.response?.data?.message || 'Unable to delete workshop.');
    }
  };

  const openParticipants = async (workshop) => {
    setParticipantsWorkshop(workshop);
    setParticipantLoading(true);
    try {
      const response = await api.get(`/admin/workshops/${workshop.id}/students`);
      setParticipants(response.data);
    } catch (participantError) {
      toast.error(participantError.response?.data?.message || 'Unable to load participants.');
    } finally {
      setParticipantLoading(false);
    }
  };

  const addStudent = async (event) => {
    event.preventDefault();
    const numericId = Number(studentId);
    if (!Number.isInteger(numericId) || numericId < 1 || !participantsWorkshop) {
      toast.error('Enter a valid student user ID.');
      return;
    }
    try {
      await api.post(`/admin/workshops/${participantsWorkshop.id}/students`, { student_id: numericId });
      setStudentId('');
      toast.success('Student added to workshop.');
      await openParticipants(participantsWorkshop);
      await load();
    } catch (addError) {
      toast.error(addError.response?.data?.message || 'Unable to add student.');
    }
  };

  const removeStudent = async (participant) => {
    if (!window.confirm(`Remove ${participant.full_name} from this workshop?`)) return;
    try {
      await api.delete(
        `/admin/workshops/${participantsWorkshop.id}/students/${participant.id}`
      );
      toast.success('Student removed from workshop.');
      await openParticipants(participantsWorkshop);
      await load();
    } catch (removeError) {
      toast.error(removeError.response?.data?.message || 'Unable to remove student.');
    }
  };

  return (
    <div className="app-shell">
      <Sidebar admin />
      <div className="main-area">
        <Navbar />
        <main className="content">
          <div className="page-heading">
            <div><span>EVENT MANAGEMENT</span><h1>Workshops</h1></div>
            <button className="primary" onClick={startCreate}><Plus size={18} /> New Workshop</button>
          </div>

          {showForm && (
            <form className="panel form-panel" onSubmit={submit}>
              <div className="form-grid">
                <label>Workshop Title
                  <input required maxLength={200} value={form.title || ''} onChange={setField('title')} />
                </label>
                <label>Workshop Date
                  <input type="date" required value={form.workshop_date || ''} onChange={setField('workshop_date')} />
                </label>
                <label>Start Time
                  <input type="time" required value={form.start_time || ''} onChange={setField('start_time')} />
                </label>
                <label>End Time
                  <input type="time" required value={form.end_time || ''} onChange={setField('end_time')} />
                </label>
                <label>Attendance Opens
                  <input type="datetime-local" value={form.attendance_start_time || ''} onChange={setField('attendance_start_time')} />
                </label>
                <label>Attendance Closes
                  <input type="datetime-local" value={form.attendance_end_time || ''} onChange={setField('attendance_end_time')} />
                </label>
                <label>Venue Name
                  <input required maxLength={200} value={form.venue_name || ''} onChange={setField('venue_name')} />
                </label>
                <label>Registration Status
                  <select value={form.registration_status} onChange={setField('registration_status')}>
                    <option value="OPEN">OPEN</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                </label>
              </div>
              <label>Description
                <textarea maxLength={5000} value={form.description || ''} onChange={setField('description')} />
              </label>
              <p className="geofence-note">
                Attendance is fixed to Convocation Hall ({CONVOCATION_HALL.latitude}, {CONVOCATION_HALL.longitude})
                within {CONVOCATION_HALL.radiusMeters} metres.
              </p>
              <div className="row-actions">
                <button className="primary" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingId ? 'Update Workshop' : 'Create Workshop'}
                </button>
                <button className="outline" type="button" onClick={() => setShowForm(false)}>Cancel</button>
              </div>
            </form>
          )}

          {loading ? <div className="loader">Loading workshops…</div>
            : error && !rows.length ? <div className="panel empty">{error}</div>
              : rows.length === 0 ? <div className="panel empty">No workshops have been created yet.</div>
                : (
                  <div className="workshop-cards">
                    {rows.map((workshop) => (
                      <article className="panel workshop-card" key={workshop.id}>
                        <div className="card-status">
                          <span className={`badge ${workshop.registration_status === 'OPEN' ? 'present' : 'absent'}`}>
                            {workshop.registration_status}
                          </span>
                          <div className="row-actions">
                            <button className="icon-btn" title="Edit workshop" onClick={() => edit(workshop)}><Pencil size={17} /></button>
                            <button className="icon-btn" title="Manage participants" onClick={() => openParticipants(workshop)}><Users size={17} /></button>
                            <button className="icon-btn danger" title="Delete workshop" onClick={() => remove(workshop)}><Trash2 size={17} /></button>
                          </div>
                        </div>
                        <h2>{workshop.title}</h2>
                        <p>{workshop.description || 'No description provided.'}</p>
                        <div className="venue-line"><MapPin size={17} /><b>{workshop.venue_name}</b></div>
                        <div className="workshop-meta">
                          <span>{workshop.workshop_date}</span>
                          <span>{workshop.start_time} – {workshop.end_time}</span>
                          <span><Users size={15} /> {workshop.registrations} registered</span>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
        </main>
      </div>

      {participantsWorkshop && (
        <div className="modal-backdrop" role="presentation" onClick={(event) => {
          if (event.target === event.currentTarget) setParticipantsWorkshop(null);
        }}>
          <section className="panel modal-card" role="dialog" aria-modal="true" aria-labelledby="participants-title">
            <div className="panel-head">
              <h2 id="participants-title">Participants — {participantsWorkshop.title}</h2>
              <button className="icon-btn" aria-label="Close participants" onClick={() => setParticipantsWorkshop(null)}><X size={17} /></button>
            </div>
            <form className="participant-add" onSubmit={addStudent}>
              <label>Student user ID
                <input type="number" min="1" step="1" required value={studentId} onChange={(event) => setStudentId(event.target.value)} />
              </label>
              <button className="primary" type="submit"><UserPlus size={17} /> Add Student</button>
            </form>
            {participantLoading ? <div className="loader">Loading participants…</div>
              : participants.length === 0 ? <div className="empty">No students have been added.</div>
                : (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Student</th><th>Student ID</th><th>Registration</th><th>Action</th></tr></thead>
                      <tbody>
                        {participants.map((participant) => (
                          <tr key={participant.id}>
                            <td>{participant.full_name}<small>User ID: {participant.id}</small></td>
                            <td>{participant.student_id || '—'}</td>
                            <td>{participant.registration_status}</td>
                            <td>{participant.registration_status === 'REGISTERED'
                              && <button className="outline small" onClick={() => removeStudent(participant)}>Remove</button>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
          </section>
        </div>
      )}
    </div>
  );
}
