'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const dbPath = require.resolve('../config/db');
const originalDbModule = require.cache[dbPath];
const state = { emailExists: false, studentIdExists: false, insertError: null, user: null, queries: [] };
const fakeDb = {
  async query(sql, params = []) {
    state.queries.push({ sql, params });
    if (sql.startsWith('SELECT id FROM users WHERE email=')) {
      return [[...(state.emailExists ? [{ id: 1 }] : [])], []];
    }
    if (sql.startsWith('SELECT id FROM users WHERE student_id=')) {
      return [[...(state.studentIdExists ? [{ id: 1 }] : [])], []];
    }
    if (sql.startsWith('INSERT INTO users')) {
      if (state.insertError) throw state.insertError;
      return [{ insertId: 42 }, []];
    }
    if (sql.startsWith('SELECT * FROM users WHERE email=')) {
      return [[state.user && state.user.role === params[1] ? state.user : null].filter(Boolean), []];
    }
    throw new Error('Unexpected auth test query.');
  },
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
const controller = require('../controllers/authController');
const originalSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');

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

test('public registration always creates a STUDENT and returns a JWT', async () => {
  state.emailExists = false;
  state.studentIdExists = false;
  state.insertError = null;
  state.queries.length = 0;
  const res = response();
  await controller.register({
    body: {
      full_name: 'Test Student',
      student_id: 'test-id',
      email: 'TEST@example.test',
      password: 'safe-password-123',
      role: 'ADMIN',
    },
  }, res, (error) => { throw error; });

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.user.role, 'STUDENT');
  assert.match(state.queries.find((query) => query.sql.startsWith('INSERT INTO users')).sql, /'STUDENT'/);
  const token = jwt.verify(res.body.token, process.env.JWT_SECRET);
  assert.equal(token.id, 42);
  assert.equal(token.role, undefined);
});

test('registration rejects invalid email and duplicate-key races', async () => {
  const invalid = response();
  await controller.register({
    body: { full_name: 'Test Student', student_id: 'test-id', email: 'bad', password: 'safe-password-123' },
  }, invalid, (error) => { throw error; });
  assert.equal(invalid.statusCode, 400);

  state.insertError = Object.assign(new Error('duplicate'), { code: 'ER_DUP_ENTRY' });
  const duplicate = response();
  await controller.register({
    body: { full_name: 'Test Student', student_id: 'test-id', email: 'test@example.test', password: 'safe-password-123' },
  }, duplicate, (error) => { throw error; });
  assert.equal(duplicate.statusCode, 409);
  state.insertError = null;
});

test('login queries are constrained to the requested role', async () => {
  const passwordHash = await bcrypt.hash('safe-password-123', 4);
  state.user = {
    id: 7,
    full_name: 'Test Admin',
    student_id: null,
    email: 'admin@example.test',
    role: 'ADMIN',
    password: passwordHash,
  };
  state.queries.length = 0;
  const adminResponse = response();
  await controller.adminLogin({
    body: { email: 'admin@example.test', password: 'safe-password-123' },
  }, adminResponse, (error) => { throw error; });
  assert.equal(adminResponse.statusCode, 200);
  assert.equal(adminResponse.body.user.role, 'ADMIN');
  assert.deepEqual(state.queries.at(-1).params, ['admin@example.test', 'ADMIN']);

  const studentResponse = response();
  await controller.login({
    body: { email: 'admin@example.test', password: 'safe-password-123' },
  }, studentResponse, (error) => { throw error; });
  assert.equal(studentResponse.statusCode, 401);
  assert.deepEqual(state.queries.at(-1).params, ['admin@example.test', 'STUDENT']);
});

test.after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
  if (originalDbModule) require.cache[dbPath] = originalDbModule;
  else delete require.cache[dbPath];
});
