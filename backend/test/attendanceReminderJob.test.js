'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const cronPath = require.resolve('node-cron');
const notificationPath = require.resolve('../services/notificationService');
const jobPath = require.resolve('../jobs/attendanceReminderJob');
const originalCronModule = require.cache[cronPath];
const originalNotificationModule = require.cache[notificationPath];
const originalJobModule = require.cache[jobPath];
const scheduled = [];

require.cache[cronPath] = {
  id: cronPath,
  filename: cronPath,
  loaded: true,
  exports: {
    schedule(expression, callback) {
      const task = { expression, callback };
      scheduled.push(task);
      return task;
    },
  },
};
require.cache[notificationPath] = {
  id: notificationPath,
  filename: notificationPath,
  loaded: true,
  exports: { async sendAbsenceReminders() { return { sent: 0 }; } },
};
delete require.cache[jobPath];
const startReminderJob = require('../jobs/attendanceReminderJob');

test('does not schedule reminders unless explicitly enabled', () => {
  const task = startReminderJob({
    email: { mode: 'disabled', automaticRemindersEnabled: false },
  });
  assert.equal(task, null);
  assert.equal(scheduled.length, 0);
});

test('schedules the 15-minute job only with explicit enabled email configuration', () => {
  const task = startReminderJob({
    email: { mode: 'test', automaticRemindersEnabled: true },
  });
  assert.equal(task.expression, '*/15 * * * *');
  assert.equal(scheduled.length, 1);
});

test('refuses an enabled reminder job when email mode is disabled', () => {
  assert.throws(
    () => startReminderJob({
      email: { mode: 'disabled', automaticRemindersEnabled: true },
    }),
    /cannot run while email sending is disabled/
  );
});

test.after(() => {
  if (originalCronModule) require.cache[cronPath] = originalCronModule;
  else delete require.cache[cronPath];
  if (originalNotificationModule) require.cache[notificationPath] = originalNotificationModule;
  else delete require.cache[notificationPath];
  if (originalJobModule) require.cache[jobPath] = originalJobModule;
  else delete require.cache[jobPath];
});
