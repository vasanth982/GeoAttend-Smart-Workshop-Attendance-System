import { useEffect, useState } from 'react';
import { Send, Eye, RefreshCw } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';

export default function EmailManagement(){
 const[rows,setRows]=useState([]);
 const[stats,setStats]=useState([]);
 const[preview,setPreview]=useState(null);
 const load=()=>api.get('/admin/emails').then(response=>{
  setRows(response.data.rows||[]);
  setStats(response.data.stats||[]);
 }).catch(error=>toast.error(error.response?.data?.message||'Unable to load email notifications'));
 useEffect(()=>{load()},[]);

 const sendAll=async()=>{if(!window.confirm('Send a one-time attendance reminder to each eligible registered student who has no attendance record?'))return;try{const response=await api.post('/admin/emails/send-reminders',{});toast.success(`${response.data.sent} accepted, ${response.data.failed} failed`);load();}catch(error){toast.error(error.response?.data?.message||'Reminder process failed')}};
 const resend=async id=>{if(!window.confirm('Retry this notification?'))return;try{await api.post(`/admin/emails/${id}/resend`);toast.success('Notification retry completed');load();}catch(error){toast.error(error.response?.data?.message||'Resend failed')}};
 const reannounce=async workshopId=>{
  if(!window.confirm('Send this workshop announcement again to every recipient?'))return;
  try{const response=await api.post(`/admin/emails/workshops/${workshopId}/announce`);toast.success(`${response.data.sent} sent, ${response.data.failed} failed`);load();}catch(error){toast.error(error.response?.data?.message||'Announcement process failed')};
 };
 const view=async id=>{try{const response=await api.get(`/admin/emails/${id}/preview`);setPreview(response.data);}catch(error){toast.error(error.response?.data?.message||'Unable to preview email')}};

 return(
  <div className="app-shell"><Sidebar admin/><div className="main-area"><Navbar/><main className="content">
   <div className="page-heading"><div><span>COMMUNICATION</span><h1>Email Notifications</h1></div><button className="primary" onClick={sendAll}><Send size={17}/> Send Absent Reminders</button></div>
   <section className="panel"><h2>Workshop Announcement Emails</h2><div className="table-wrap"><table><thead><tr><th>Workshop</th><th>Students</th><th>Attempted</th><th>SMTP accepted</th><th>Failed</th><th>Pending</th><th>Missing</th><th>Last Notification</th><th>Action</th></tr></thead><tbody>
    {stats.map(stat=><tr key={stat.workshop_id}><td>{stat.workshop_name}</td><td>{stat.total_students}</td><td>{stat.attempted}</td><td>{stat.sent}</td><td>{stat.failed}</td><td>{stat.pending}</td><td>{stat.missing}</td><td>{stat.last_notification?new Date(stat.last_notification).toLocaleString():'—'}</td><td><button className="icon-btn" title="Retry failed or missing recipients" onClick={()=>reannounce(stat.workshop_id)}><Send size={16}/></button></td></tr>)}
   </tbody></table>{!stats.length&&<div className="empty">No workshop announcement history.</div>}</div></section>
   <section className="panel"><div className="table-wrap"><table><thead><tr><th>Student</th><th>Workshop</th><th>Type</th><th>Recipient</th><th>Status</th><th>Sent At</th><th>Actions</th></tr></thead><tbody>
    {rows.map(row=><tr key={row.id}><td><b>{row.full_name}</b><small>{row.student_id}</small></td><td>{row.workshop_name}</td><td>{row.notification_type||'ATTENDANCE_REMINDER'}</td><td>{row.recipient_email}</td><td><span className={`badge ${row.email_status==='SENT'?'present':row.email_status==='FAILED'?'absent':'pending'}`}>{row.email_status}</span></td><td>{row.sent_at?new Date(row.sent_at).toLocaleString():'—'}</td><td><div className="row-actions"><button className="icon-btn" title="Preview" onClick={()=>view(row.id)}><Eye size={17}/></button><button className="icon-btn" title="Retry" onClick={()=>resend(row.id)}><RefreshCw size={17}/></button></div></td></tr>)}
   </tbody></table>{!rows.length&&<div className="empty">No email notification history.</div>}</div></section>
   {preview&&<section className="panel email-preview"><div className="panel-head"><h2>Email Preview</h2><button className="icon-btn" onClick={()=>setPreview(null)}>×</button></div><b>Subject: {preview.subject}</b>{preview.html?<div dangerouslySetInnerHTML={{__html:preview.html}}/>:<pre>{preview.body}</pre>}</section>}
  </main></div></div>
 );
}
