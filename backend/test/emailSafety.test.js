'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const nodemailerPath = require.resolve('nodemailer');
const emailServicePath = require.resolve('../services/emailService');
const originalNodemailerModule = require.cache[nodemailerPath];
const originalEmailServiceModule = require.cache[emailServicePath];
const envNames = [
  'EMAIL_MODE',
  'ENABLE_AUTOMATIC_REMINDERS',
  'EMAIL_TEST_RECIPIENT',
  'EMAIL_HOST',
  'EMAIL_USER',
  'EMAIL_PASS',
  'EMAIL_FROM',
];
const originalEnv = Object.fromEntries(
  envNames.map((name) => [name, process.env[name]])
);
const sentMessages = [];
let transportCreations = 0;

require.cache[nodemailerPath] = {
  id: nodemailerPath,
  filename: nodemailerPath,
  loaded: true,
  exports: {
    createTransport() {
      transportCreations++;
      return {
        async sendMail(message) {
          sentMessages.push(message);
          return { accepted: [message.to] };
        },
        async verify() {
          return true;
        },
      };
    },
  },
};
delete require.cache[emailServicePath];
const email = require('../services/emailService');

function setTestTransport() {
  process.env.ENABLE_AUTOMATIC_REMINDERS = 'false';
  process.env.EMAIL_HOST = 'smtp.test.invalid';
  process.env.EMAIL_USER = 'sender@example.test';
  process.env.EMAIL_PASS = 'test-only-placeholder';
  process.env.EMAIL_FROM = 'GeoAttend Test <sender@example.test>';
}

test('disabled mode refuses send and SMTP verification without creating a transport', async () => {
  process.env.EMAIL_MODE = 'disabled';
  process.env.ENABLE_AUTOMATIC_REMINDERS = 'false';
  const createdBefore = transportCreations;

  await assert.rejects(
    email.send({ to: 'student@example.test', subject: 'test', text: 'test' }),
    { code: 'EMAIL_DISABLED' }
  );
  await assert.rejects(email.verify(), { code: 'EMAIL_DISABLED' });

  assert.equal(transportCreations, createdBefore);
  assert.equal(sentMessages.length, 0);
});

test('test mode routes all messages to the single configured test recipient', async () => {
  setTestTransport();
  process.env.EMAIL_MODE = 'test';
  process.env.EMAIL_TEST_RECIPIENT = 'owner-test@example.test';

  await email.send({
    to: 'student@example.test',
    subject: 'test',
    text: 'test',
  });

  assert.equal(sentMessages.at(-1).to, 'owner-test@example.test');
});

test('live mode preserves the requested recipient', async () => {
  setTestTransport();
  process.env.EMAIL_MODE = 'live';

  await email.send({
    to: 'student@example.test',
    subject: 'test',
    text: 'test',
  });

  assert.equal(sentMessages.at(-1).to, 'student@example.test');
});

test.after(() => {
  for (const name of envNames) {
    if (originalEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalEnv[name];
  }
  if (originalNodemailerModule) require.cache[nodemailerPath] = originalNodemailerModule;
  else delete require.cache[nodemailerPath];
  if (originalEmailServiceModule) require.cache[emailServicePath] = originalEmailServiceModule;
  else delete require.cache[emailServicePath];
});
