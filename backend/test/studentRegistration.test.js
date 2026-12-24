'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../config/db');
const originalDbModule = require.cache[dbPath];
const state = { workshopStatus: 'OPEN', registration: null, inserted: 0, updated: 0, committed: 0, rolledBack: 0 };
const connection = {
  async beginTransaction() {},
  async commit() { state.committed++; },
  async rollback() { state.rolledBack++; },
  release() {},
  async query(sql, params = []) {
    if (sql.startsWith('SELECT registration_status FROM workshops')) {
      return [[{ registration_status: state.workshopStatus }], []];
    }
    if (sql.startsWith('SELECT id,registration_status FROM workshop_registrations')) {
      return [[...(state.registration ? [{ ...state.registration }] : [])], []];
    }
    if (sql.startsWith('UPDATE workshop_registrations')) {
      state.updated++;
      state.registration.registration_status = 'REGISTERED';
      return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith('INSERT INTO workshop_registrations')) {
      state.inserted++;
      state.registration = { id: 9, registration_status: 'REGISTERED', student_id: params[0], workshop_id: params[1] };
      return [{ insertId: 9 }, []];
    }
    throw new Error('Unexpected registration test query.');
  },
};
const fakeDb = { async getConnection() { return connection; } };
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
const controller = require('../controllers/studentController');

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

function request() {
  return { params: { id: '4' }, user: { id: 12 } };
}

test('registers once and rejects a duplicate active registration', async () => {
  state.workshopStatus = 'OPEN';
  state.registration = null;
  state.inserted = 0;
  const first = response();
  await controller.registerWorkshop(request(), first, (error) => { throw error; });
  assert.equal(first.statusCode, 201);
  assert.equal(state.inserted, 1);

  const duplicate = response();
  await controller.registerWorkshop(request(), duplicate, (error) => { throw error; });
  assert.equal(duplicate.statusCode, 409);
  assert.equal(state.inserted, 1);
});

test('reactivates a removed registration without creating a duplicate row', async () => {
  state.workshopStatus = 'OPEN';
  state.registration = { id: 11, registration_status: 'REMOVED' };
  state.inserted = 0;
  state.updated = 0;
  const res = response();
  await controller.registerWorkshop(request(), res, (error) => { throw error; });
  assert.equal(res.statusCode, 201);
  assert.equal(state.updated, 1);
  assert.equal(state.inserted, 0);
  assert.equal(state.registration.registration_status, 'REGISTERED');
});

test('rejects registration when a workshop is closed', async () => {
  state.workshopStatus = 'CLOSED';
  state.registration = null;
  state.inserted = 0;
  const res = response();
  await controller.registerWorkshop(request(), res, (error) => { throw error; });
  assert.equal(res.statusCode, 400);
  assert.equal(state.inserted, 0);
});

test.after(() => {
  if (originalDbModule) require.cache[dbPath] = originalDbModule;
  else delete require.cache[dbPath];
});
