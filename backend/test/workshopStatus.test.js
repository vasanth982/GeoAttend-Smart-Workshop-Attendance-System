'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeRegistrationStatus } = require('../utils/workshopStatus');

test('uses the database OPEN/CLOSED convention and accepts legacy aliases', () => {
  assert.equal(normalizeRegistrationStatus('OPEN'), 'OPEN');
  assert.equal(normalizeRegistrationStatus('CLOSED'), 'CLOSED');
  assert.equal(normalizeRegistrationStatus('ACTIVE'), 'OPEN');
  assert.equal(normalizeRegistrationStatus('INACTIVE'), 'CLOSED');
  assert.equal(normalizeRegistrationStatus('', 'CLOSED'), 'CLOSED');
});

test('rejects unsupported workshop availability values', () => {
  assert.throws(() => normalizeRegistrationStatus('REGISTERED'), { status: 400 });
});
