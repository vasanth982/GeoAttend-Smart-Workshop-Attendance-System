'use strict';

const LIVE_DATABASE_NAME = 'geoattend_db';

function readBoolean(value, name, defaultValue) {
  if (value === undefined || value === null || value === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`${name} must be either true or false.`);
}

function validateDatabaseTarget(env = process.env) {
  const databaseName = String(env.DB_NAME || LIVE_DATABASE_NAME).trim();
  if (!/^[A-Za-z0-9_$-]+$/.test(databaseName)) {
    throw new Error('DB_NAME contains unsupported characters.');
  }

  const allowLiveDatabase = readBoolean(
    env.ALLOW_LIVE_DATABASE,
    'ALLOW_LIVE_DATABASE',
    false
  );
  if (
    databaseName.toLowerCase() === LIVE_DATABASE_NAME
    && !allowLiveDatabase
  ) {
    throw new Error(
      'Local startup against geoattend_db is blocked. Configure a separate staging DB_NAME.'
    );
  }

  return databaseName;
}

module.exports = { LIVE_DATABASE_NAME, validateDatabaseTarget };
