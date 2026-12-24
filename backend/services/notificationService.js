'use strict';

const db = require('../config/db');
const email = require('./emailService');
const { kolkataParts } = require('../utils/attendancePolicy');
const { loadEmailConfig } = require('../config/emailConfig');

const REMINDER_TYPE = 'ATTENDANCE_REMINDER';
const ANNOUNCEMENT_TYPE = 'WORKSHOP_ANNOUNCEMENT';

exports.sendAbsenceReminders = async (workshopId) => {
  let id = null;
  if (workshopId !== undefined && workshopId !== null && String(workshopId).trim() !== '') {
    id = Number(workshopId);
    if (!Number.isInteger(id) || id < 1) {
      throw Object.assign(new Error('Workshop ID must be a positive integer.'), { status: 400 });
    }
  }
  if (loadEmailConfig().mode === 'disabled') {
    return { processed: 0, sent: 0, failed: 0, skipped: 0, disabled: true };
  }

  let where = `w.attendance_end_time IS NOT NULL
    AND w.attendance_end_time <= ?
    AND NOT EXISTS (
      SELECT 1 FROM email_notifications n
      WHERE n.student_id=wr.student_id AND n.workshop_id=wr.workshop_id
        AND n.notification_type='ATTENDANCE_REMINDER'
    )`;
  const now = kolkataParts();
  const params = [`${now.date} ${now.time}`];
  if (id !== null) {
    where += ' AND w.id=?';
    params.push(id);
  }

  const [rows] = await db.query(
    `SELECT wr.student_id,wr.workshop_id,u.full_name,u.email,w.title,w.workshop_date,w.attendance_end_time
     FROM workshop_registrations wr
     JOIN users u ON u.id=wr.student_id
     JOIN workshops w ON w.id=wr.workshop_id
     LEFT JOIN attendance a ON a.student_id=wr.student_id AND a.workshop_id=wr.workshop_id
     WHERE wr.registration_status='REGISTERED' AND a.id IS NULL AND ${where}`,
    params
  );

  let processed = 0;
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const recipient of rows) {
    const subject = 'Workshop Attendance Reminder – Report to Venue';
    const text = email.preview({
      name: recipient.full_name,
      workshop: recipient.title,
      date: recipient.workshop_date,
    });
    const [claim] = await db.query(
      `INSERT IGNORE INTO email_notifications
       (student_id,workshop_id,recipient_email,subject,email_status,notification_type)
       VALUES(?,?,?,?, 'PENDING', ?)`,
      [recipient.student_id, recipient.workshop_id, recipient.email, subject, REMINDER_TYPE]
    );
    if (claim.affectedRows === 0) {
      const [existing] = await db.query(
        `SELECT id FROM email_notifications
         WHERE student_id=? AND workshop_id=? AND notification_type=?`,
        [recipient.student_id, recipient.workshop_id, REMINDER_TYPE]
      );
      if (existing.length) {
        skipped++;
        continue;
      }
      throw new Error('Could not create the attendance reminder notification record.');
    }

    processed++;
    try {
      await email.send({ to: recipient.email, subject, text });
    } catch (error) {
      await db.query(
        "UPDATE email_notifications SET email_status='FAILED',sent_at=NULL,error_message=? WHERE student_id=? AND workshop_id=? AND notification_type=?",
        [error.message, recipient.student_id, recipient.workshop_id, REMINDER_TYPE]
      );
      failed++;
      continue;
    }
    await db.query(
      "UPDATE email_notifications SET email_status='SENT',sent_at=NOW(),error_message=NULL WHERE student_id=? AND workshop_id=? AND notification_type=?",
      [recipient.student_id, recipient.workshop_id, REMINDER_TYPE]
    );
    sent++;
  }
  return { processed, sent, failed, skipped };
};

exports.resend = async (id) => {
  if (loadEmailConfig().mode === 'disabled') {
    throw Object.assign(new Error('Email sending is disabled by configuration.'), {
      code: 'EMAIL_DISABLED',
      status: 503,
    });
  }
  const notificationId = Number(id);
  if (!Number.isInteger(notificationId) || notificationId < 1) {
    throw Object.assign(new Error('Notification ID is invalid.'), { status: 400 });
  }
  const [rows] = await db.query(
    `SELECT n.*,u.full_name,w.title,w.workshop_date,w.description,w.start_time,w.end_time,
        w.venue_name,w.attendance_radius
     FROM email_notifications n
     JOIN users u ON u.id=n.student_id
     JOIN workshops w ON w.id=n.workshop_id
     WHERE n.id=?`,
    [notificationId]
  );
  if (!rows.length) throw Object.assign(new Error('Notification not found.'), { status: 404 });
  const notification = rows[0];
  if (notification.notification_type === ANNOUNCEMENT_TYPE && notification.email_status === 'SENT') {
    return { alreadyAccepted: true };
  }
  const content = notification.notification_type === ANNOUNCEMENT_TYPE
    ? email.announcementContent(notification)
    : {
      subject: notification.subject,
      text: email.preview({
        name: notification.full_name,
        workshop: notification.title,
        date: notification.workshop_date,
      }),
    };
  try {
    await email.send({
      to: notification.recipient_email,
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
  } catch (error) {
    await db.query(
      "UPDATE email_notifications SET email_status='FAILED',error_message=? WHERE id=?",
      [error.message, notificationId]
    );
    throw error;
  }
  await db.query(
    "UPDATE email_notifications SET email_status='SENT',sent_at=NOW(),error_message=NULL,subject=? WHERE id=?",
    [content.subject, notificationId]
  );
  return { sent: true };
};

exports.sendWorkshopAnnouncements = async (workshopId) => {
  const id = Number(workshopId);
  if (!Number.isInteger(id) || id < 1) {
    throw Object.assign(new Error('Workshop ID is invalid.'), { status: 400 });
  }
  if (loadEmailConfig().mode === 'disabled') {
    return { processed: 0, sent: 0, failed: 0, disabled: true };
  }
  const [[workshopRows], [students]] = await Promise.all([
    db.query('SELECT * FROM workshops WHERE id=?', [id]),
    db.query("SELECT id,full_name,email FROM users WHERE role='STUDENT'"),
  ]);
  if (!workshopRows.length) return { processed: 0, sent: 0, failed: 0 };
  const workshop = workshopRows[0];
  let sent = 0;
  let failed = 0;
  for (const student of students) {
    const content = email.announcementContent(workshop);
    await db.query(
      `INSERT IGNORE INTO email_notifications
       (student_id,workshop_id,recipient_email,subject,email_status,notification_type)
       VALUES(?,?,?,?,'PENDING','WORKSHOP_ANNOUNCEMENT')`,
      [student.id, id, student.email, content.subject]
    );
    const [notifications] = await db.query(
      `SELECT id,email_status FROM email_notifications
       WHERE student_id=? AND workshop_id=? AND notification_type=?`,
      [student.id, id, ANNOUNCEMENT_TYPE]
    );
    if (!notifications.length) {
      throw new Error('Could not create the workshop announcement notification record.');
    }
    if (notifications[0].email_status === 'SENT') continue;
    try {
      await email.send({
        to: student.email,
        subject: content.subject,
        text: content.text,
        html: content.html,
      });
    } catch (error) {
      await db.query(
        "UPDATE email_notifications SET email_status='FAILED',sent_at=NULL,error_message=? WHERE id=?",
        [error.message, notifications[0].id]
      );
      console.error('[Workshop announcement failed]', error.message);
      failed++;
      continue;
    }
    await db.query(
      "UPDATE email_notifications SET email_status='SENT',sent_at=NOW(),error_message=NULL WHERE id=?",
      [notifications[0].id]
    );
    sent++;
  }
  return { processed: students.length, sent, failed };
};
