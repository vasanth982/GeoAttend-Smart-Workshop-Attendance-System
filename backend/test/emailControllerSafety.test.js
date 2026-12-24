'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../config/db');
const notificationPath = require.resolve('../services/notificationService');
const emailPath = require.resolve('../services/emailService');
const controllerPath = require.resolve('../controllers/emailController');
const originalModules = new Map(
  [dbPath, notificationPath, emailPath, controllerPath]
    .map((modulePath) => [modulePath, require.cache[modulePath]])
);
const originalMode = process.env.EMAIL_MODE;
const originalAutomaticReminders = process.env.ENABLE_AUTOMATIC_REMINDERS;
let databaseQueries = 0;
let notificationCalls = 0;
let responseBody;

process.env.EMAIL_MODE = 'disabled';
process.env.ENABLE_AUTOMATIC_REMINDERS = 'false';
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    async query() {
      databaseQueries++;
      return [[], []];
    },
  },
};
require.cache[notificationPath] = {
  id: notificationPath,
  filename: notificationPath,
  loaded: true,
  exports: {
    async sendAbsenceReminders() {
      notificationCalls++;
      return { disabled: true };
    },
    async resend() {
      notificationCalls++;
    },
  },
};
require.cache[emailPath] = {
  id: emailPath,
  filename: emailPath,
  loaded: true,
  exports: {},
};
delete require.cache[controllerPath];
const controller = require('../controllers/emailController');

function response() {
  return {
    json(body) {
      responseBody = body;
      return this;
    },
    status() {
      return this;
    },
  };
}

test('manual reannouncement is a no-op before database access in disabled mode', async () => {
  await controller.reannounce(
    { params: { workshopId: '5' } },
    response(),
    (error) => { throw error; }
  );

  assert.equal(responseBody.disabled, true);
  assert.equal(databaseQueries, 0);
  assert.equal(notificationCalls, 0);
});

test.after(() => {
  if (originalMode === undefined) delete process.env.EMAIL_MODE;
  else process.env.EMAIL_MODE = originalMode;
  if (originalAutomaticReminders === undefined) {
    delete process.env.ENABLE_AUTOMATIC_REMINDERS;
  } else {
    process.env.ENABLE_AUTOMATIC_REMINDERS = originalAutomaticReminders;
  }
  for (const [modulePath, moduleValue] of originalModules) {
    if (moduleValue) require.cache[modulePath] = moduleValue;
    else delete require.cache[modulePath];
  }
});
