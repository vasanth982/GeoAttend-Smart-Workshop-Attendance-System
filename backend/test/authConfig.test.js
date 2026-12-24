'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { validateJwtSecret } = require('../config/authConfig');

const originalSecret = process.env.JWT_SECRET;

test('rejects a missing JWT secret', () => {
  delete process.env.JWT_SECRET;
  assert.throws(validateJwtSecret, /at least 32 bytes/);
});

test('rejects the documented example placeholder', () => {
  process.env.JWT_SECRET = 'replace-this-with-a-cryptographically-random-secret';
  assert.throws(validateJwtSecret, /strong random value/);
});

test('rejects long but low-entropy values', () => {
  process.env.JWT_SECRET = 'A'.repeat(64);
  assert.throws(validateJwtSecret, /strong random value/);
});

test('accepts a generated strong secret without altering it', () => {
  const secret = crypto.randomBytes(48).toString('hex');
  process.env.JWT_SECRET = secret;
  assert.equal(validateJwtSecret(), secret);
});

test.after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});
