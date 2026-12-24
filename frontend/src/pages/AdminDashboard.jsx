import { useEffect, useState } from 'react';
import { CalendarDays, Mail, Percent, RefreshCw, UserCheck, Users, UserX } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../services/api';
import toast from 'react-hot-toast';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import StatCard from '../components/StatCard';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/admin/dashboard');
      setData(response.data);
    } catch (loadError) {
      const message = loadError.response?.data?.message || 'Unable to load the admin dashboard.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const cards = data?.cards;
  const pie = cards ? [
    { name: 'Present', value: cards.present },
    { name: 'Absent', value: cards.absent },
  ] : [];

  return (
    <div className="app-shell">
      <Sidebar admin />
      <div className="main-area">
        <Navbar />
        <main className="content">
          <div className="page-heading">
            <div><span>ADMIN OVERVIEW</span><h1>Dashboard</h1></div>
            <button className="outline" onClick={load} disabled={loading}><RefreshCw size={16} /> Refresh</button>
          </div>
          {loading && !data ? <div className="loader">Loading dashboard…</div>
            : error && !data ? <div className="panel empty">{error}</div>
              : data && (
                <>
                  <div className="stats-grid admin-stats">
                    <StatCard icon={Users} label="Registered Students" value={cards.students} color="blue" />
                    <StatCard icon={UserCheck} label="Present" value={cards.present} color="green" />
                    <StatCard icon={UserX} label="Absent" value={cards.absent} color="red" />
                    <StatCard icon={Percent} label="Attendance" value={`${cards.attendancePercentage}%`} color="teal" />
                    <StatCard icon={CalendarDays} label="Workshops" value={cards.workshops} color="purple" />
                    <StatCard icon={Mail} label="Pending Emails" value={cards.pendingEmails} color="orange" />
                  </div>
                  {error && <div className="location-result error">{error}</div>}
                  <div className="charts-grid">
                    <section className="panel">
                      <h2>Present vs Absent</h2>
                      <div className="chart"><ResponsiveContainer><PieChart>
                        <Pie data={pie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={4}>
                          {pie.map((item, index) => <Cell key={item.name} fill={index ? '#ef6a6a' : '#16a085'} />)}
                        </Pie><Tooltip />
                      </PieChart></ResponsiveContainer></div>
                    </section>
                    <section className="panel">
                      <h2>Department-wise Students</h2>
                      <div className="chart"><ResponsiveContainer><BarChart data={data.departments}>
                        <XAxis dataKey="department" /><YAxis /><Tooltip /><Bar dataKey="count" fill="#2463eb" radius={[6, 6, 0, 0]} />
                      </BarChart></ResponsiveContainer></div>
                    </section>
                    <section className="panel">
                      <h2>Workshop-wise Attendance</h2>
                      <div className="chart"><ResponsiveContainer><BarChart data={data.workshopStats}>
                        <XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="present" fill="#16a085" /><Bar dataKey="registered" fill="#9aa8bf" />
                      </BarChart></ResponsiveContainer></div>
                    </section>
                    <section className="panel">
                      <h2>Daily Attendance</h2>
                      <div className="chart"><ResponsiveContainer><LineChart data={[...data.daily].reverse()}>
                        <XAxis dataKey="date" /><YAxis /><Tooltip /><Line type="monotone" dataKey="count" stroke="#2463eb" strokeWidth={3} />
                      </LineChart></ResponsiveContainer></div>
                    </section>
                  </div>
                </>
              )}
        </main>
      </div>
    </div>
  );
}
