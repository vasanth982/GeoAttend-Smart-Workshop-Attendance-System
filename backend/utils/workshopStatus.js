'use strict';

function normalizeRegistrationStatus(value, fallback = 'OPEN') {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const status = String(value).trim().toUpperCase();
  if (status === 'OPEN' || status === 'ACTIVE') return 'OPEN';
  if (status === 'CLOSED' || status === 'INACTIVE') return 'CLOSED';
  throw Object.assign(new Error('Registration status must be OPEN or CLOSED'), { status: 400 });
}

module.exports = { normalizeRegistrationStatus };
