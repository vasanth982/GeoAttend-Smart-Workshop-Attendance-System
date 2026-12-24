'use strict';

const EMAIL_MODES = new Set(['disabled', 'test', 'live']);
const EMAIL_PATTERN = /^[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+$/i;

function readBoolean(value, name, defaultValue) {
  if (value === undefined || value === null || value === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`${name} must be either true or false.`);
}

function loadEmailConfig(env = process.env) {
  const mode = String(env.EMAIL_MODE || 'disabled').trim().toLowerCase();
  if (!EMAIL_MODES.has(mode)) {
    throw new Error('EMAIL_MODE must be disabled, test, or live.');
  }

  const automaticRemindersEnabled = readBoolean(
    env.ENABLE_AUTOMATIC_REMINDERS,
    'ENABLE_AUTOMATIC_REMINDERS',
    false
  );
  const testRecipient = String(env.EMAIL_TEST_RECIPIENT || '').trim();

  if (mode === 'test' && !EMAIL_PATTERN.test(testRecipient)) {
    throw new Error('EMAIL_TEST_RECIPIENT must be a single valid address when EMAIL_MODE=test.');
  }
  if (automaticRemindersEnabled && mode === 'disabled') {
    throw new Error('Automatic reminders require EMAIL_MODE=test or EMAIL_MODE=live.');
  }

  return { mode, automaticRemindersEnabled, testRecipient };
}

module.exports = { loadEmailConfig };
