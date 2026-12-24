'use strict';

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mysql = require('mysql2/promise');
const email = require('../services/emailService');
const { validateRuntimeConfig } = require('../config/runtimeConfig');

async function checkWorkshopEmails() {
  const runtimeConfig = validateRuntimeConfig();
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: runtimeConfig.databaseName,
  });
  try {
    const [[database]] = await connection.query('SELECT DATABASE() AS database_name');
    if (database.database_name !== runtimeConfig.databaseName) {
      throw new Error('The connected database does not match the validated DB_NAME.');
    }
    const [[students]] = await connection.query(
      "SELECT COUNT(*) total FROM users WHERE role='STUDENT'"
    );
    const [[workshop]] = await connection.query(
      'SELECT id FROM workshops ORDER BY id DESC LIMIT 1'
    );
    if (!workshop) {
      console.log(JSON.stringify({ database: runtimeConfig.databaseName, students: students.total, latestWorkshop: false }));
      return;
    }
    const [[summary]] = await connection.query(
      `SELECT COUNT(*) attempted,
        SUM(email_status='SENT') accepted,
        SUM(email_status='FAILED') failed,
        SUM(email_status='PENDING') pending,
        COUNT(DISTINCT student_id) recipients
       FROM email_notifications
       WHERE workshop_id=? AND notification_type='WORKSHOP_ANNOUNCEMENT'`,
      [workshop.id]
    );
    const report = {
      database: runtimeConfig.databaseName,
      students: Number(students.total),
      latestWorkshop: true,
      announcementAttempts: Number(summary.attempted || 0),
      recipientsAttempted: Number(summary.recipients || 0),
      acceptedBySmtp: Number(summary.accepted || 0),
      failed: Number(summary.failed || 0),
      pending: Number(summary.pending || 0),
      notAttempted: Math.max(Number(students.total) - Number(summary.recipients || 0), 0),
      smtpVerification: 'not run',
    };
    if (process.argv.includes('--verify-smtp')) {
      try {
        await email.verify();
        report.smtpVerification = 'connection verified; no message sent';
      } catch (error) {
        report.smtpVerification = error.code === 'EMAIL_DISABLED'
          ? 'disabled by configuration; no connection attempted'
          : 'failed; details withheld';
      }
    }
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await connection.end();
  }
}

checkWorkshopEmails().catch((error) => {
  console.error('Email diagnostics failed:', error.code || error.name, error.message);
  process.exitCode = 1;
});
