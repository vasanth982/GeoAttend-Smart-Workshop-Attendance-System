import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, Clock, MapPin, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { CONVOCATION_HALL } from '../constants/geofence';

export default function WorkshopDetails(){
 const {id}=useParams();
 const[workshop,setWorkshop]=useState(null);
 const[loading,setLoading]=useState(true);

 useEffect(()=>{
  const load=()=>{
   api.get(`/workshops/${id}`).then(response=>setWorkshop(response.data)).catch(error=>{
    toast.error(error.response?.data?.message||'Unable to load workshop details');
   }).finally(()=>setLoading(false));
  };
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
 },[id]);

 const register=async()=>{
  try{
   const response=await api.post(`/students/workshops/${id}/register`);
   toast.success(response.data.message);
   setWorkshop(current=>current?({...current,registrationStatus:'REGISTERED'}):current);
  }catch(error){
   toast.error(error.response?.data?.message||'Unable to register for this workshop');
  }
 };

 if(loading)return <div className="app-shell"><Sidebar/><div className="main-area"><Navbar/><div className="loader">Loading workshop…</div></div></div>;
 if(!workshop)return <div className="app-shell"><Sidebar/><div className="main-area"><Navbar/><main className="content"><div className="empty">Workshop not found.</div></main></div></div>;

 const closed=workshop.registration_status !== 'OPEN';
 const registered=workshop.registrationStatus==='REGISTERED'||Boolean(workshop.registration_id);
 return(
  <div className="app-shell"><Sidebar/><div className="main-area"><Navbar/><main className="content">
   <div className="page-heading"><div><span>WORKSHOP DETAILS</span><h1>{workshop.title}</h1></div></div>
   <section className="panel">
    <p>{workshop.description||'No description provided.'}</p>
    <div className="stats-grid" style={{gridTemplateColumns:'repeat(3,minmax(0,1fr))'}}>
     <div className="panel"><CalendarDays/><b> Date</b><p>{workshop.workshop_date}</p></div>
     <div className="panel"><Clock/><b> Time</b><p>{workshop.start_time} – {workshop.end_time}</p></div>
     <div className="panel"><MapPin/><b> Venue</b><p>{workshop.venue_name}</p></div>
    </div>
    <div className="venue-line"><ShieldCheck/><span>Attendance is verified within <b>{CONVOCATION_HALL.radiusMeters} metres</b> of College Convocation Hall using server-side geolocation checks.</span></div>
    <p><b>Registration status:</b> {closed?'Registration currently closed':'Registration open'}</p>
    <button className="primary" disabled={closed||registered} onClick={register}>
     {registered?'Already registered':closed?'Registration closed':'REGISTER FOR THIS WORKSHOP'}
    </button>
   </section>
  </main></div></div>
 );
}
