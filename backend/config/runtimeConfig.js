'use strict';

const { loadEmailConfig } = require('./emailConfig');
const { LIVE_DATABASE_NAME, validateDatabaseTarget } = require('./databaseSafety');

function validateRuntimeConfig(env = process.env) {
  const databaseName = validateDatabaseTarget(env);
  const email = loadEmailConfig(env);

  if (email.mode === 'test' && databaseName.toLowerCase() === LIVE_DATABASE_NAME) {
    throw new Error('EMAIL_MODE=test requires a separate staging database.');
  }

  return { databaseName, email };
}

module.exports = { validateRuntimeConfig };
