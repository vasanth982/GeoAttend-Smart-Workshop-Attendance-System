import { useEffect, useState } from 'react';
import { MapPin, Navigation, CheckCircle2, AlertCircle, RefreshCw, Clock } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import MapView from '../components/MapView';
import AttendanceCard from '../components/AttendanceCard';
import { CONVOCATION_HALL } from '../constants/geofence';

export default function StudentAttendance(){
 const [workshops,setWorkshops]=useState([]);
 const [selected,setSelected]=useState('');
 const [status,setStatus]=useState(null);
 const [schedule,setSchedule]=useState(null);
 const [coords,setCoords]=useState(null);
 const [loading,setLoading]=useState(false);
 const [fetchLoading,setFetchLoading]=useState(true);
 const [fetchError,setFetchError]=useState('');
 const [confirmed,setConfirmed]=useState(null);

 const loadWorkshops=async()=>{
  setFetchLoading(true);setFetchError('');
  try{
   const response=await api.get('/students/workshops');
   const allRows=Array.isArray(response.data)?response.data:(response.data.workshops||[]);
   const rows=allRows.filter(item=>item.registrationStatus==='REGISTERED'||Boolean(item.registration_id));
   setWorkshops(rows);
   setSelected(current=>rows.some(item=>String(item.id)==String(current))?String(current):(rows[0]?String(rows[0].id):''));
  }catch(error){
   const message=error.response?.data?.message||error.message||'Unable to load workshops.';
   setFetchError(message);toast.error(message);
  }finally{setFetchLoading(false)}
 };

 const loadSchedule=async(workshopId)=>{
  if(!workshopId)return setSchedule(null);
  try{
   const response=await api.get(`/attendance/schedule/${workshopId}`);
   setSchedule(response.data);
  }catch(error){
   setSchedule({state:'closed',canMark:false,message:error.response?.data?.message||'Unable to check attendance schedule.'});
  }
 };

 useEffect(()=>{
  loadWorkshops();
  const workshopInterval=setInterval(loadWorkshops,5000);
  const onVisible=()=>{if(document.visibilityState==='visible')loadWorkshops()};
  document.addEventListener('visibilitychange',onVisible);window.addEventListener('focus',loadWorkshops);
  return()=>{clearInterval(workshopInterval);document.removeEventListener('visibilitychange',onVisible);window.removeEventListener('focus',loadWorkshops)};
 },[]);

 useEffect(()=>{
  setStatus(null);setCoords(null);
  loadSchedule(selected);
  if(!selected)return;
  const scheduleInterval=setInterval(()=>loadSchedule(selected),1000);
  return()=>clearInterval(scheduleInterval);
 },[selected]);

 const verify=()=>{
  if(!schedule?.canMark)return;
  if(!navigator.geolocation){setStatus({ok:false,message:'Location services are not supported by this browser.'});return}
  setLoading(true);
  navigator.geolocation.getCurrentPosition(async position=>{
   const body={workshop_id:Number(selected),latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy};
   setCoords(body);
   try{
    const response=await api.post('/attendance/verify-location',body);
    setStatus({ok:true,message:response.data.message,distance:response.data.distance});
    toast.success(response.data.message);
   }catch(error){setStatus({ok:false,message:error.response?.data?.message||'Location verification failed',distance:error.response?.data?.distance})}
   finally{setLoading(false)}
  },error=>{
   setLoading(false);
   setStatus({ok:false,message:error.code===1?'Location permission denied. Please enable location access.':'Location could not be obtained. Enable location services and try again.'});
  },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 };

 const mark=async()=>{
  if(!coords||!status?.ok||!schedule?.canMark)return;
  try{
   const response=await api.post('/attendance/mark',coords);
   setConfirmed(response.data.attendance);toast.success(response.data.message);
  }catch(error){toast.error(error.response?.data?.message||'Could not mark attendance');loadSchedule(selected)}
 };

 const workshop=workshops.find(item=>String(item.id)==String(selected));
 const scheduleText=schedule?.state==='before'?'Attendance has not started yet.':schedule?.state==='closed'?'Attendance is closed.':schedule?.state==='open'?'Attendance is open.':'Checking attendance schedule…';
 const formatScheduled=(value)=>value?String(value).replace('T',' ').replace(/:00$/,''):'Not configured';

 return (
  <div className="app-shell"><Sidebar/><div className="main-area"><Navbar/><main className="content">
   <div className="page-heading"><div><span>LOCATION ATTENDANCE</span><h1>Verify your presence</h1></div><button className="outline" onClick={loadWorkshops} disabled={fetchLoading}><RefreshCw size={16}/> {fetchLoading?'Refreshing…':'Refresh Workshops'}</button></div>
   {confirmed?<AttendanceCard record={confirmed}/>:(
    <div className="attendance-layout"><section className="panel location-panel">
     <div className="panel-head"><h2>Select Workshop</h2></div>
     {fetchLoading?<div className="loader">Loading workshops…</div>:fetchError?<div className="location-result error"><AlertCircle/><div><h3>Could not load workshops</h3><p>{fetchError}</p></div></div>:workshops.length===0?<div className="empty">You are not registered for any workshop.</div>:(
      <>
       <select className="wide-select" value={selected} onChange={event=>{setSelected(event.target.value)}}>{workshops.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}</select>
       {workshop&&<><div className="workshop-summary"><MapPin/><div><b>College Convocation Hall</b><span>{workshop.workshop_date} · {workshop.start_time} – {workshop.end_time}</span></div></div><MapView latitude={CONVOCATION_HALL.latitude} longitude={CONVOCATION_HALL.longitude} radius={CONVOCATION_HALL.radiusMeters}/><p className="geofence-note">Attendance is accepted only when your location accuracy confirms you are within {CONVOCATION_HALL.radiusMeters} metres of the Convocation Hall.</p></>}
       {schedule&&<div className={`location-result ${schedule.canMark?'success':'error'}`}><Clock/><div><h3>{scheduleText}</h3>{schedule.state==='before'&&<p>Scheduled opening time: {formatScheduled(schedule.openingTime)}</p>}{schedule.state==='closed'&&schedule.closingTime&&<p>Scheduled closing time: {formatScheduled(schedule.closingTime)}</p>}</div></div>}
       <button className="primary full location-button" onClick={verify} disabled={loading||!selected||!schedule?.canMark}><Navigation size={19}/>{loading?'Checking your location…':'Verify My Location'}</button>
      </>
     )}
     {status&&<div className={`location-result ${status.ok?'success':'error'}`}>{status.ok?<CheckCircle2/>:<AlertCircle/>}<div><h3>{status.ok?'Location Verified Successfully!':'Attendance Restricted!'}</h3><p>{status.message}</p>{status.distance!==undefined&&<span>Calculated distance: {status.distance} metres</span>}</div></div>}
     {status?.ok&&schedule?.canMark&&<button className="mark-button" onClick={mark}><CheckCircle2/> MARK MY ATTENDANCE</button>}
    </section></div>
   )}
  </main></div></div>
 );
}
