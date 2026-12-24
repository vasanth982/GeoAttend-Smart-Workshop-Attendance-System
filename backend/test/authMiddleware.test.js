'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const dbPath = require.resolve('../config/db');
const originalDbModule = require.cache[dbPath];
const originalSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
const fakeDb = {
  async query() {
    return [[{
      id: 4,
      full_name: 'Current Student',
      student_id: 'test-id',
      email: 'student@example.test',
      role: 'STUDENT',
    }], []];
  },
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
const authenticate = require('../middleware/authMiddleware');
const requireAdmin = require('../middleware/adminMiddleware');

test('uses the current database role instead of trusting a stale JWT role claim', async () => {
  const token = jwt.sign({ id: 4, role: 'ADMIN' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let proceeded = false;
  await authenticate(req, res, (error) => {
    if (error) throw error;
    proceeded = true;
  });
  assert.equal(proceeded, true);
  assert.equal(req.user.role, 'STUDENT');

  let adminProceeded = false;
  requireAdmin(req, res, () => { adminProceeded = true; });
  assert.equal(adminProceeded, false);
  assert.equal(res.statusCode, 403);
});

test.after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
  if (originalDbModule) require.cache[dbPath] = originalDbModule;
  else delete require.cache[dbPath];
});
