import { useEffect, useState } from 'react';
import { Plus, Save, Search, Trash2 } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';

const emptyForm = {
  full_name: '',
  student_id: '',
  email: '',
  password: '',
  phone: '',
  department: '',
  year_of_study: '',
};

export default function ManageStudents() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async (requestedPage = page) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/admin/students', {
        params: { search, department, year, page: requestedPage, limit: 10 },
      });
      setRows(response.data.rows);
      setTotal(response.data.total);
      setPage(response.data.page);
    } catch (loadError) {
      const message = loadError.response?.data?.message || 'Unable to load students.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
  }, []);

  const setField = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post('/admin/students', form);
      toast.success('Student added.');
      setShowForm(false);
      setForm({ ...emptyForm });
      await load();
    } catch (saveError) {
      toast.error(saveError.response?.data?.message || 'Unable to add student.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (student) => {
    if (!window.confirm(`Delete ${student.full_name}? Accounts with history cannot be deleted.`)) return;
    try {
      await api.delete(`/admin/students/${student.id}`);
      toast.success('Student deleted.');
      await load();
    } catch (removeError) {
      toast.error(removeError.response?.data?.message || 'Unable to delete student.');
    }
  };

  return (
    <div className="app-shell">
      <Sidebar admin />
      <div className="main-area">
        <Navbar />
        <main className="content">
          <div className="page-heading">
            <div><span>ADMINISTRATION</span><h1>Student Management</h1></div>
            <button className="primary" onClick={() => {
              setForm({ ...emptyForm });
              setShowForm((visible) => !visible);
            }}><Plus size={18} /> Add Student</button>
          </div>
          {showForm && (
            <form className="panel form-panel" onSubmit={save}>
              <div className="form-grid">
                <label>Full Name<input required maxLength={100} value={form.full_name} onChange={setField('full_name')} /></label>
                <label>Student ID<input maxLength={50} value={form.student_id} onChange={setField('student_id')} /></label>
                <label>Email<input type="email" required maxLength={100} value={form.email} onChange={setField('email')} /></label>
                <label>Password<input type="password" required minLength={8} maxLength={72} value={form.password} onChange={setField('password')} /></label>
                <label>Phone<input maxLength={15} value={form.phone} onChange={setField('phone')} /></label>
                <label>Department<input maxLength={100} value={form.department} onChange={setField('department')} /></label>
                <label>Year of Study
                  <select value={form.year_of_study} onChange={setField('year_of_study')}>
                    <option value="">Select</option><option>1st Year</option><option>2nd Year</option>
                    <option>3rd Year</option><option>4th Year</option>
                  </select>
                </label>
              </div>
              <button className="primary" type="submit" disabled={saving}><Save size={17} />{saving ? 'Saving…' : 'Save Student'}</button>
            </form>
          )}
          <section className="panel">
            <div className="filter-bar">
              <div className="search"><Search /><input placeholder="Search name or ID" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
              <select value={department} onChange={(event) => setDepartment(event.target.value)}>
                <option value="">All departments</option><option>CSE</option><option>ECE</option>
                <option>EEE</option><option>IT</option><option>Mechanical</option><option>Civil</option>
              </select>
              <select value={year} onChange={(event) => setYear(event.target.value)}>
                <option value="">All years</option><option>1st Year</option><option>2nd Year</option>
                <option>3rd Year</option><option>4th Year</option>
              </select>
              <button className="outline" onClick={() => load(1)} disabled={loading}>Apply</button>
            </div>
            {loading ? <div className="loader">Loading students…</div>
              : error && !rows.length ? <div className="empty">{error}</div>
                : (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>User ID</th><th>Student</th><th>Student ID</th><th>Email</th><th>Department</th><th>Year</th><th>Action</th></tr></thead>
                      <tbody>
                        {rows.map((student) => (
                          <tr key={student.id}>
                            <td>{student.id}</td><td><b>{student.full_name}</b></td><td>{student.student_id || '—'}</td>
                            <td>{student.email}</td><td>{student.department || '—'}</td><td>{student.year_of_study || '—'}</td>
                            <td><button className="icon-btn danger" title="Delete student" onClick={() => remove(student)}><Trash2 size={17} /></button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!rows.length && <div className="empty">No students found.</div>}
                    {total > 10 && (
                      <div className="pagination">
                        <span>Page {page} of {Math.ceil(total / 10)} · {total} students</span>
                        <div className="row-actions">
                          <button className="outline small" onClick={() => load(page - 1)} disabled={loading || page <= 1}>Previous</button>
                          <button className="outline small" onClick={() => load(page + 1)} disabled={loading || page >= Math.ceil(total / 10)}>Next</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
          </section>
        </main>
      </div>
    </div>
  );
}
