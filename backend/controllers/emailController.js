const db=require('../config/db');
const notifications=require('../services/notificationService');
const email=require('../services/emailService');
const {loadEmailConfig}=require('../config/emailConfig');

exports.list=async(req,res,next)=>{
 try{
  const[rows]=await db.query(`SELECT n.*,u.full_name,u.student_id,w.title workshop_name FROM email_notifications n JOIN users u ON u.id=n.student_id JOIN workshops w ON w.id=n.workshop_id ORDER BY n.created_at DESC`);
  const[stats]=await db.query(`SELECT COALESCE(w.title,'Unknown workshop') workshop_name,n.workshop_id,
   (SELECT COUNT(*) FROM users WHERE role='STUDENT') total_students,
   COUNT(DISTINCT n.student_id) attempted,
   SUM(n.email_status='SENT') sent,SUM(n.email_status='FAILED') failed,SUM(n.email_status='PENDING') pending,
   (SELECT COUNT(*) FROM users s WHERE s.role='STUDENT' AND NOT EXISTS(SELECT 1 FROM email_notifications x WHERE x.workshop_id=n.workshop_id AND x.student_id=s.id AND x.notification_type='WORKSHOP_ANNOUNCEMENT')) missing,
   MAX(n.sent_at) last_notification
   FROM email_notifications n LEFT JOIN workshops w ON w.id=n.workshop_id
   GROUP BY n.workshop_id,w.title ORDER BY last_notification DESC`);
  res.json({rows,stats});
 }catch(e){next(e)}
};
exports.sendReminders=async(req,res,next)=>{
 try{
  const rawId=(req.body||{}).workshop_id;
  const workshopId=rawId===undefined||rawId===null||String(rawId).trim()===''?null:Number(rawId);
  if(workshopId!==null&&(!Number.isInteger(workshopId)||workshopId<1))return res.status(400).json({message:'Workshop ID must be a positive integer.'});
  const result=await notifications.sendAbsenceReminders(workshopId);
  res.json({message:result.disabled?'Email sending is disabled by configuration.':'Reminder process completed',...result});
 }catch(error){next(error)}
};
exports.resend=async(req,res,next)=>{try{await notifications.resend(req.params.id);res.json({message:'Notification sent successfully'});}catch(e){next(e)}};
exports.reannounce=async(req,res,next)=>{
 try{
  if(loadEmailConfig().mode==='disabled'){
   return res.json({message:'Email sending is disabled by configuration.',processed:0,sent:0,failed:0,disabled:true});
  }
  await db.query(`INSERT IGNORE INTO email_notifications(student_id,workshop_id,recipient_email,subject,email_status,notification_type)
   SELECT s.id,w.id,s.email,
    CONCAT('NEW WORKSHOP ANNOUNCEMENT – ',w.title),'PENDING','WORKSHOP_ANNOUNCEMENT'
   FROM users s JOIN workshops w ON w.id=? WHERE s.role='STUDENT'`,[req.params.workshopId]);
  const[rows]=await db.query("SELECT id FROM email_notifications WHERE workshop_id=? AND notification_type='WORKSHOP_ANNOUNCEMENT' AND email_status!='SENT'",[req.params.workshopId]);
  let sent=0,failed=0;
  for(const row of rows){
   try{await notifications.resend(row.id);sent++;}catch(e){failed++;}
  }
  res.json({message:'Workshop announcement process completed',sent,failed,processed:rows.length});
 }catch(e){next(e)}
};
exports.preview=async(req,res,next)=>{
 try{
  const[rows]=await db.query(`SELECT n.*,u.full_name,w.title,w.description,w.workshop_date,w.start_time,w.end_time,w.venue_name,w.attendance_radius FROM email_notifications n JOIN users u ON u.id=n.student_id JOIN workshops w ON w.id=n.workshop_id WHERE n.id=?`,[req.params.id]);
  if(!rows.length)return res.status(404).json({message:'Notification not found'});
  const n=rows[0];
  if(n.notification_type==='WORKSHOP_ANNOUNCEMENT'){
   const content=email.announcementContent(n);
   res.json({subject:content.subject,body:content.text,html:content.html});
  }else{
   res.json({subject:n.subject,body:email.preview({name:n.full_name,workshop:n.title,date:n.workshop_date})});
  }
 }catch(e){next(e)}
};
