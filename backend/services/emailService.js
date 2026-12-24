const nodemailer=require('nodemailer');
const geofence=require('../utils/geofence');
const {loadEmailConfig}=require('../config/emailConfig');
function transport(){
 const host=process.env.EMAIL_HOST||process.env.SMTP_HOST;
 const port=Number(process.env.EMAIL_PORT||process.env.SMTP_PORT||587);
 const secure=String(process.env.EMAIL_SECURE||process.env.SMTP_SECURE||'false').toLowerCase()==='true';
 const user=process.env.EMAIL_USER||process.env.SMTP_USER;
 const pass=process.env.EMAIL_PASS||process.env.SMTP_PASS;
 if(!host||!user||!pass)throw new Error('Gmail SMTP credentials are not configured');
 return nodemailer.createTransport({host,port,secure,auth:{user,pass}});
}
exports.send=async({to,subject,text,html})=>{
 const emailConfig=loadEmailConfig();
 if(emailConfig.mode==='disabled'){
  throw Object.assign(new Error('Email sending is disabled by configuration.'),{code:'EMAIL_DISABLED',status:503});
 }
 const user=process.env.EMAIL_USER||process.env.SMTP_USER;
 const from=process.env.EMAIL_FROM||process.env.SMTP_FROM||`GeoAttend <${user||'no-reply@geoattend.local'}>`;
 const recipient=emailConfig.mode==='test'?emailConfig.testRecipient:to;
 return transport().sendMail({from,to:recipient,subject,text,html});
};
exports.preview=({name,workshop,date})=>`Dear ${name},\n\nYou have successfully registered for the workshop, but our system shows that your attendance has not yet been marked.\n\nYou need to report to the venue within the specified time.\n\nVenue: College Convocation Hall\nWorkshop: ${workshop}\nDate: ${date}\n\nPlease contact the workshop administrator if you have already attended or require assistance.\n\nRegards,\nWorkshop Administration Team.`;
exports.verify=async()=>{
 if(loadEmailConfig().mode==='disabled'){
  throw Object.assign(new Error('SMTP verification is disabled by configuration.'),{code:'EMAIL_DISABLED',status:503});
 }
 return transport().verify();
};
function escapeHtml(value){
 return String(value??'').replace(/[&<>"']/g,(character)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[character]));
}
exports.announcementContent=(workshop)=>{
 const title=escapeHtml(workshop.title),description=escapeHtml(workshop.description||'No additional description provided.');
 const date=escapeHtml(workshop.workshop_date),start=escapeHtml(workshop.start_time),end=escapeHtml(workshop.end_time),venue=escapeHtml(workshop.venue_name||'College Convocation Hall');
 const radius=geofence.radiusMeters;
 const frontendUrl=(process.env.FRONTEND_URL||process.env.RENDER_EXTERNAL_URL||'http://localhost:5173').replace(/\/+$/,'');
 const registerUrl=`${frontendUrl}/student/login?redirect=/student/workshops/${encodeURIComponent(workshop.id)}`;
 const subject=`NEW WORKSHOP ANNOUNCEMENT – ${workshop.title}`;
 const text=`Dear Student,\n\nA new workshop has been announced.\n\nWorkshop: ${workshop.title}\nDescription: ${workshop.description||''}\nDate: ${workshop.workshop_date}\nTime: ${workshop.start_time} - ${workshop.end_time}\nVenue: ${venue}\n\nRegister at: ${registerUrl}\n\nAttendance must be marked within ${radius} metres of the Convocation Hall.\n\nGeoAttend Workshop Administration Team`;
 const html=`<!doctype html><html><body style="margin:0;background:#eef4ff;font-family:Arial,sans-serif;color:#172033"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 8px 30px rgba(36,99,235,.12)"><tr><td style="background:#2463eb;padding:24px;color:#fff;font-size:20px;font-weight:bold">GeoAttend – College Workshop Portal</td></tr><tr><td style="padding:32px"><h1 style="margin:0 0 12px;color:#2463eb;font-size:28px">A New Workshop Has Been Announced!</h1><p style="line-height:1.6">Dear Student,</p><p style="line-height:1.6">We are excited to inform you that a new workshop has been created at your college. You are invited to participate—review the details below and register to reserve your participation.</p><table role="presentation" width="100%" cellpadding="12" cellspacing="0" style="margin:20px 0;background:#f7f9fd;border-radius:10px;border:1px solid #e5eaf3"><tr><td><b>Workshop Name</b><br>${title}</td></tr><tr><td><b>Description</b><br>${description}</td></tr><tr><td><b>Date</b><br>${date}</td></tr><tr><td><b>Time</b><br>${start} – ${end}</td></tr><tr><td><b>Venue</b><br>${venue}</td></tr><tr><td><b>Attendance Requirement</b><br>Mark attendance within ${radius} metres of the Convocation Hall.</td></tr></table><div style="text-align:center;margin:28px 0"><a href="${registerUrl}" style="display:inline-block;background:#2463eb;color:#fff;text-decoration:none;padding:15px 28px;border-radius:8px;font-weight:bold">REGISTER FOR WORKSHOP</a></div></td></tr><tr><td style="padding:20px 32px;background:#172033;color:#dce5f5;text-align:center;font-size:13px">Thank you,<br><b>GeoAttend Workshop Administration Team</b></td></tr></table></td></tr></table></body></html>`;
 return {subject,text,html,registerUrl};
};
