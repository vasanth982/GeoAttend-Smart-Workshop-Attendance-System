import { useEffect, useState } from 'react';
import { MapPin, CalendarDays, ClipboardCheck, Clock, User, RefreshCw } from 'lucide-react';
import api from '../services/api';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import StatCard from '../components/StatCard';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function StudentDashboard(){
 const [profile,setProfile]=useState({});
 const [workshops,setWorkshops]=useState([]);
 const [history,setHistory]=useState([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');

 const load=async()=>{
  try{
   const [profileResponse,workshopResponse,historyResponse]=await Promise.all([
    api.get('/students/profile'),
    api.get('/students/workshops'),
    api.get('/attendance/student')
   ]);
   setProfile(profileResponse.data);
   setWorkshops(workshopResponse.data.workshops||workshopResponse.data||[]);
   setHistory(historyResponse.data);
   setError('');
  }catch(loadError){
   setError(loadError.response?.data?.message||loadError.message||'Unable to load dashboard workshops.');
  }finally{
   setLoading(false);
  }
 };

 useEffect(()=>{
  load();
  const interval=setInterval(load,5000);
  const onVisible=()=>{if(document.visibilityState==='visible')load()};
  document.addEventListener('visibilitychange',onVisible);
  window.addEventListener('focus',load);
  return()=>{
   clearInterval(interval);
   document.removeEventListener('visibilitychange',onVisible);
   window.removeEventListener('focus',load);
  };
 },[]);

 const register=async(workshopId)=>{
  try{
   await api.post(`/students/workshops/${workshopId}/register`);
   toast.success('Workshop registration successful');
   await load();
  }catch(registerError){
   toast.error(registerError.response?.data?.message||'Unable to register for this workshop');
  }
 };

 const dateParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).reduce((result,part)=>{if(part.type!=='literal')result[part.type]=part.value;return result},{});
 const today=`${dateParts.year}-${dateParts.month}-${dateParts.day}`;
 const nextWorkshop=workshops
  .filter(item=>String(item.workshop_date).slice(0,10)>=today)
  .sort((first,second)=>String(first.workshop_date).localeCompare(String(second.workshop_date)))[0];
 const registeredCount=workshops.filter(item=>item.registrationStatus==='REGISTERED'||Boolean(item.registration_id)).length;
 const presentCount=history.filter(item=>item.status==='PRESENT').length;
 return (
  <div className="app-shell">
   <Sidebar/>
   <div className="main-area">
    <Navbar/>
    <main className="content">
     <div className="page-heading">
      <div><span>STUDENT DASHBOARD</span><h1>Welcome, {profile.full_name||'Student'}</h1></div>
      <button className="outline" onClick={load} disabled={loading}><RefreshCw size={16}/> Refresh</button>
     </div>
     <div className="stats-grid">
      <StatCard icon={ClipboardCheck} label="All Workshops" value={workshops.length} color="blue"/>
      <StatCard icon={MapPin} label="Registered Workshops" value={registeredCount} color="green"/>
      <StatCard icon={CalendarDays} label="Next Workshop" value={nextWorkshop?.workshop_date||'None upcoming'} color="teal"/>
      <StatCard icon={Clock} label="Present Attendance" value={presentCount} color="purple"/>
     </div>
     {loading&&<div className="loader">Loading workshops…</div>}
     {error&&<div className="location-result error"><span>{error}</span></div>}
     {!loading&&!error&&workshops.length===0&&<div className="panel empty">No workshops have been created yet.</div>}
     <div className="dashboard-grid">
      <section className="panel workshop-panel">
       <div className="panel-head"><div><span>ALL WORKSHOPS</span><h2>Workshop availability</h2></div></div>
       {workshops.map(item=>{
        const registered=item.registrationStatus==='REGISTERED'||item.registration_id;
        const open=item.registration_status==='OPEN';
        return(
         <article className="panel" key={item.id} style={{marginBottom:12}}>
          <h3>{item.title}</h3>
          <p>{item.description||'No description provided.'}</p>
          <div className="venue-line"><MapPin size={18}/><b>{item.venue_name}</b><span>{item.workshop_date} · {item.start_time} – {item.end_time}</span></div>
          <p><b>Registration:</b> {registered?'REGISTERED':'NOT REGISTERED'} · <b>{open?'Registration open':'Registration closed'}</b> · <b>Attendance:</b> {Number(item.attended)>0?'PRESENT':registered?'NOT MARKED':'NOT REGISTERED'}</p>
          <div className="row-actions">
           <Link className="outline small" to={`/student/workshops/${item.id}`}>Details</Link>
           {registered?<button className="primary small" disabled>Registered</button>:open&&<button className="primary small" onClick={()=>register(item.id)}>Register</button>}
          </div>
         </article>
        );
       })}
      </section>
      <section className="panel profile-panel">
       <div className="avatar-large"><User/></div><h3>{profile.full_name}</h3><span>{profile.student_id}</span>
       <dl><div><dt>Department</dt><dd>{profile.department||'—'}</dd></div><div><dt>Year</dt><dd>{profile.year_of_study||'—'}</dd></div><div><dt>Email</dt><dd>{profile.email}</dd></div></dl>
      </section>
     </div>
    </main>
   </div>
  </div>
 );
}
