'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const requireAdmin = require('../middleware/adminMiddleware');
const requireStudent = require('../middleware/studentMiddleware');

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('allows only ADMIN claims through admin role middleware', () => {
  const adminResponse = response();
  let adminNext = false;
  requireAdmin({ user: { role: 'ADMIN' } }, adminResponse, () => { adminNext = true; });
  assert.equal(adminNext, true);

  const studentResponse = response();
  let studentNext = false;
  requireAdmin({ user: { role: 'STUDENT' } }, studentResponse, () => { studentNext = true; });
  assert.equal(studentNext, false);
  assert.equal(studentResponse.statusCode, 403);
});

test('allows only STUDENT claims through student role middleware', () => {
  const studentResponse = response();
  let studentNext = false;
  requireStudent({ user: { role: 'STUDENT' } }, studentResponse, () => { studentNext = true; });
  assert.equal(studentNext, true);

  const adminResponse = response();
  let adminNext = false;
  requireStudent({ user: { role: 'ADMIN' } }, adminResponse, () => { adminNext = true; });
  assert.equal(adminNext, false);
  assert.equal(adminResponse.statusCode, 403);
});
