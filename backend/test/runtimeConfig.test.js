'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEmailConfig } = require('../config/emailConfig');
const { validateDatabaseTarget } = require('../config/databaseSafety');
const { validateRuntimeConfig } = require('../config/runtimeConfig');

test('email delivery and automatic reminders default to disabled', () => {
  assert.deepEqual(loadEmailConfig({}), {
    mode: 'disabled',
    automaticRemindersEnabled: false,
    testRecipient: '',
  });
});

test('email configuration rejects invalid modes, booleans, and missing test recipient', () => {
  assert.throws(() => loadEmailConfig({ EMAIL_MODE: 'sometimes' }), /EMAIL_MODE/);
  assert.throws(
    () => loadEmailConfig({ ENABLE_AUTOMATIC_REMINDERS: 'yes' }),
    /ENABLE_AUTOMATIC_REMINDERS/
  );
  assert.throws(
    () => loadEmailConfig({ EMAIL_MODE: 'test' }),
    /EMAIL_TEST_RECIPIENT/
  );
  assert.throws(
    () => loadEmailConfig({
      EMAIL_MODE: 'test',
      EMAIL_TEST_RECIPIENT: 'owner@example.test,student@example.test',
    }),
    /EMAIL_TEST_RECIPIENT/
  );
  assert.throws(
    () => loadEmailConfig({
      EMAIL_MODE: 'disabled',
      ENABLE_AUTOMATIC_REMINDERS: 'true',
    }),
    /require EMAIL_MODE/
  );
});

test('test mode requires a staging database and explicit test recipient', () => {
  assert.throws(
    () => validateRuntimeConfig({
      DB_NAME: 'geoattend_db',
      ALLOW_LIVE_DATABASE: 'true',
      EMAIL_MODE: 'test',
      EMAIL_TEST_RECIPIENT: 'owner@example.test',
    }),
    /requires a separate staging database/
  );

  assert.deepEqual(
    validateRuntimeConfig({
      DB_NAME: 'geoattend_staging_db',
      EMAIL_MODE: 'test',
      EMAIL_TEST_RECIPIENT: 'owner@example.test',
    }),
    {
      databaseName: 'geoattend_staging_db',
      email: {
        mode: 'test',
        automaticRemindersEnabled: false,
        testRecipient: 'owner@example.test',
      },
    }
  );
});

test('local startup refuses the live database unless explicitly opted in', () => {
  assert.throws(
    () => validateDatabaseTarget({}),
    /startup against geoattend_db is blocked/
  );
  assert.equal(
    validateDatabaseTarget({ DB_NAME: 'geoattend_staging_db' }),
    'geoattend_staging_db'
  );
  assert.equal(
    validateDatabaseTarget({
      DB_NAME: 'geoattend_db',
      ALLOW_LIVE_DATABASE: 'true',
    }),
    'geoattend_db'
  );
});
