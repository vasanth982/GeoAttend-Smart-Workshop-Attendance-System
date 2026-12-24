import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s\t\r]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export default function AttendanceRecords() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [workshop, setWorkshop] = useState('');
  const [date, setDate] = useState('');
  const [workshops, setWorkshops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [correction, setCorrection] = useState(null);
  const [correctionStatus, setCorrectionStatus] = useState('PRESENT');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/attendance/admin', {
        params: { search, department, workshop, date },
      });
      setRows(response.data);
    } catch (loadError) {
      const message = loadError.response?.data?.message || 'Unable to load attendance records.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    api.get('/workshops')
      .then((response) => setWorkshops(response.data))
      .catch((loadError) => toast.error(loadError.response?.data?.message || 'Unable to load workshops.'));
  }, []);

  const exportCsv = () => {
    if (!rows.length) {
      toast.error('There are no attendance records to export.');
      return;
    }
    const headers = [
      'Student Name', 'Student ID', 'Email', 'Department', 'Workshop', 'Date', 'Time',
      'Latitude', 'Longitude', 'Distance', 'Status',
    ];
    const csv = [
      headers.map(csvCell).join(','),
      ...rows.map((record) => [
        record.full_name, record.student_id, record.email, record.department, record.workshop_name,
        record.attendance_date, record.attendance_time, record.latitude, record.longitude,
        record.distance_from_venue, record.status,
      ].map(csvCell).join(',')),
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'geoattend-attendance.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const beginCorrection = (record) => {
    setCorrection(record);
    setCorrectionStatus(record.status === 'PRESENT' ? 'ABSENT' : 'PRESENT');
    setReason('');
  };

  const saveCorrection = async (event) => {
    event.preventDefault();
    if (!correction || !reason.trim()) return;
    setSaving(true);
    try {
      await api.put(`/attendance/${correction.id}/correct`, {
        status: correctionStatus,
        reason: reason.trim(),
      });
      toast.success('Attendance corrected and audit logged.');
      setCorrection(null);
      await load();
    } catch (saveError) {
      toast.error(saveError.response?.data?.message || 'Unable to correct attendance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-shell">
      <Sidebar admin />
      <div className="main-area">
        <Navbar />
        <main className="content">
          <div className="page-heading">
            <div><span>ATTENDANCE MANAGEMENT</span><h1>Attendance Records</h1></div>
            <button className="outline" onClick={exportCsv} disabled={!rows.length}><Download size={17} /> Export CSV</button>
          </div>
          <section className="panel">
            <div className="filter-bar">
              <div className="search"><Search /><input placeholder="Student name or ID" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
              <select value={department} onChange={(event) => setDepartment(event.target.value)}>
                <option value="">Department</option><option>CSE</option><option>ECE</option>
                <option>EEE</option><option>IT</option><option>Mechanical</option><option>Civil</option>
              </select>
              <select value={workshop} onChange={(event) => setWorkshop(event.target.value)}>
                <option value="">All workshops</option>
                {workshops.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
              </select>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              <button className="outline" onClick={load} disabled={loading}>Apply</button>
            </div>
            {loading ? <div className="loader">Loading attendance…</div>
              : error && !rows.length ? <div className="empty">{error}</div>
                : (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Student</th><th>Student ID</th><th>Department</th><th>Workshop</th><th>Date &amp; Time</th><th>Coordinates</th><th>Distance</th><th>Status</th><th>Action</th></tr></thead>
                      <tbody>
                        {rows.map((record) => (
                          <tr key={record.id}>
                            <td><b>{record.full_name}</b><small>{record.email}</small></td>
                            <td>{record.student_id || '—'}</td><td>{record.department || '—'}</td>
                            <td>{record.workshop_name}</td><td>{record.attendance_date}<small>{record.attendance_time}</small></td>
                            <td>{record.latitude}<small>{record.longitude}</small></td>
                            <td>{record.distance_from_venue}m</td>
                            <td><span className={`badge ${record.status === 'PRESENT' ? 'present' : 'absent'}`}>{record.status}</span></td>
                            <td><button className="outline small" onClick={() => beginCorrection(record)}>Correct</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!rows.length && <div className="empty">No attendance records match these filters.</div>}
                  </div>
                )}
          </section>
        </main>
      </div>
      {correction && (
        <div className="modal-backdrop" role="presentation" onClick={(event) => {
          if (event.target === event.currentTarget) setCorrection(null);
        }}>
          <form className="panel modal-card" onSubmit={saveCorrection} role="dialog" aria-modal="true">
            <div className="panel-head"><h2>Correct attendance</h2><button className="icon-btn" type="button" onClick={() => setCorrection(null)}>×</button></div>
            <p>{correction.full_name} · {correction.workshop_name}</p>
            <label>Corrected status
              <select value={correctionStatus} onChange={(event) => setCorrectionStatus(event.target.value)}>
                <option value="PRESENT">PRESENT</option><option value="ABSENT">ABSENT</option>
              </select>
            </label>
            <label>Reason
              <textarea required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
            <button className="primary" type="submit" disabled={saving || !reason.trim()}>{saving ? 'Saving…' : 'Save Correction'}</button>
          </form>
        </div>
      )}
    </div>
  );
}
