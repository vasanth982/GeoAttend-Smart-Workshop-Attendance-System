'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../config/db');
const emailPath = require.resolve('../services/emailService');
const originalDbModule = require.cache[dbPath];
const originalEmailModule = require.cache[emailPath];
const originalEmailMode = process.env.EMAIL_MODE;
const originalAutomaticReminders = process.env.ENABLE_AUTOMATIC_REMINDERS;
process.env.EMAIL_MODE = 'live';
process.env.ENABLE_AUTOMATIC_REMINDERS = 'false';
const entries = new Map();
const sentMessages = [];
const eligibleRecipient = {
  student_id: 12,
  workshop_id: 5,
  full_name: 'Test Student',
  email: 'student@example.test',
  title: 'Test Workshop',
  workshop_date: '2026-12-24',
  attendance_end_time: '2026-12-24 12:00:00',
};
let eligibilitySql = '';
let dbQueries = 0;

const fakeDb = {
  async query(sql, params = []) {
    dbQueries++;
    if (sql.startsWith('SELECT wr.student_id')) {
      eligibilitySql = sql;
      return [[eligibleRecipient], []];
    }
    if (sql.startsWith('INSERT IGNORE INTO email_notifications')) {
      const key = `${params[0]}:${params[1]}:${params[4]}`;
      if (entries.has(key)) return [{ affectedRows: 0 }, []];
      entries.set(key, { id: 8, email_status: 'PENDING' });
      return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith('SELECT id FROM email_notifications')) {
      const key = `${params[0]}:${params[1]}:${params[2]}`;
      const entry = entries.get(key);
      return [[...(entry ? [{ id: entry.id }] : [])], []];
    }
    if (sql.startsWith('UPDATE email_notifications')) {
      for (const entry of entries.values()) {
        if (entry.id === params[params.length - 1]) entry.email_status = sql.includes("email_status='SENT'") ? 'SENT' : 'FAILED';
      }
      return [{ affectedRows: 1 }, []];
    }
    throw new Error('Unexpected notification test query.');
  },
};
const fakeEmail = {
  preview: () => 'test reminder body',
  async send(message) { sentMessages.push(message); },
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
require.cache[emailPath] = { id: emailPath, filename: emailPath, loaded: true, exports: fakeEmail };
const service = require('../services/notificationService');

test('claims reminders by notification type and sends at most once automatically', async () => {
  entries.set('12:5:WORKSHOP_ANNOUNCEMENT', { id: 7, email_status: 'SENT' });
  const first = await service.sendAbsenceReminders();
  const second = await service.sendAbsenceReminders();

  assert.match(eligibilitySql, /NOT EXISTS/);
  assert.match(eligibilitySql, /ATTENDANCE_REMINDER/);
  assert.equal(first.processed, 1);
  assert.equal(first.sent, 1);
  assert.equal(second.skipped, 1);
  assert.equal(sentMessages.length, 1);
  assert.equal(entries.has('12:5:WORKSHOP_ANNOUNCEMENT'), true);
  assert.equal(entries.has('12:5:ATTENDANCE_REMINDER'), true);
});

test('disabled email mode blocks automatic and manual notification sends before database access', async () => {
  process.env.EMAIL_MODE = 'disabled';
  process.env.ENABLE_AUTOMATIC_REMINDERS = 'false';
  const queriesBefore = dbQueries;
  const messagesBefore = sentMessages.length;

  const reminders = await service.sendAbsenceReminders();
  const announcements = await service.sendWorkshopAnnouncements(5);

  assert.equal(reminders.disabled, true);
  assert.equal(announcements.disabled, true);
  await assert.rejects(service.resend(8), { code: 'EMAIL_DISABLED' });
  assert.equal(dbQueries, queriesBefore);
  assert.equal(sentMessages.length, messagesBefore);
});

test.after(() => {
  if (originalEmailMode === undefined) delete process.env.EMAIL_MODE;
  else process.env.EMAIL_MODE = originalEmailMode;
  if (originalAutomaticReminders === undefined) delete process.env.ENABLE_AUTOMATIC_REMINDERS;
  else process.env.ENABLE_AUTOMATIC_REMINDERS = originalAutomaticReminders;
  if (originalDbModule) require.cache[dbPath] = originalDbModule;
  else delete require.cache[dbPath];
  if (originalEmailModule) require.cache[emailPath] = originalEmailModule;
  else delete require.cache[emailPath];
});
