'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const dbPath = require.resolve('../config/db');
const notificationPath = require.resolve('../services/notificationService');
const originalDbModule = require.cache[dbPath];
const originalNotificationModule = require.cache[notificationPath];
const state = {
  insertParams: null,
  updateSql: '',
  updateParams: null,
  registrationStatus: 'OPEN',
  historyCounts: [0, 0, 0],
  deleted: 0,
  announcements: 0,
};

const connection = {
  async beginTransaction() {},
  async commit() {},
  async rollback() {},
  release() {},
  async query(sql, params = []) {
    if (sql.startsWith('INSERT INTO workshops')) {
      state.insertParams = params;
      return [{ insertId: 33 }, []];
    }
    if (sql.startsWith('SELECT registration_status FROM workshops')) {
      return [[{ registration_status: state.registrationStatus }], []];
    }
    if (sql.startsWith('UPDATE workshops')) {
      state.updateSql = sql;
      state.updateParams = params;
      return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith('SELECT id,title FROM workshops')) {
      return [[{ id: 33, title: 'Test Workshop' }], []];
    }
    if (sql.startsWith('SELECT COUNT(*) AS total FROM workshop_registrations')) {
      return [[{ total: state.historyCounts[0] }], []];
    }
    if (sql.startsWith('SELECT COUNT(*) AS total FROM attendance')) {
      return [[{ total: state.historyCounts[1] }], []];
    }
    if (sql.startsWith('SELECT COUNT(*) AS total FROM email_notifications')) {
      return [[{ total: state.historyCounts[2] }], []];
    }
    if (sql.startsWith('DELETE FROM workshops')) {
      state.deleted++;
      return [{ affectedRows: 1 }, []];
    }
    if (sql.startsWith('INSERT INTO audit_logs')) return [{ affectedRows: 1 }, []];
    throw new Error('Unexpected workshop test query.');
  },
};
const fakeDb = { async getConnection() { return connection; } };
const fakeNotifications = {
  async sendWorkshopAnnouncements() {
    state.announcements++;
    return { processed: 0, sent: 0, failed: 0 };
  },
};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };
require.cache[notificationPath] = {
  id: notificationPath,
  filename: notificationPath,
  loaded: true,
  exports: fakeNotifications,
};
const controller = require('../controllers/workshopController');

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

function request(body = {}) {
  return {
    body,
    params: { id: '33' },
    user: { id: 1 },
  };
}

const validWorkshop = {
  title: 'Test Workshop',
  description: 'Isolated test only',
  workshop_date: '2026-12-24',
  start_time: '10:00',
  end_time: '11:00',
  attendance_start_time: '2026-12-24T09:30',
  attendance_end_time: '2026-12-24T10:30',
  venue_name: 'College Convocation Hall',
  registration_status: 'ACTIVE',
};

test('creates workshops with canonical status and fixed hall geofence values', async () => {
  state.insertParams = null;
  state.announcements = 0;
  const res = response();
  await controller.create(request(validWorkshop), res, (error) => { throw error; });

  assert.equal(res.statusCode, 201);
  assert.equal(state.insertParams[8], 13.174139);
  assert.equal(state.insertParams[9], 80.097889);
  assert.equal(state.insertParams[10], 100);
  assert.equal(state.insertParams[11], 'OPEN');
  assert.equal(state.announcements, 1);
});

test('updates workshop fields without rewriting stored coordinates or radius', async () => {
  state.registrationStatus = 'OPEN';
  state.updateSql = '';
  const res = response();
  await controller.update(request({
    ...validWorkshop,
    registration_status: 'CLOSED',
    latitude: -40,
    longitude: 150,
    attendance_radius: 5000,
  }), res, (error) => { throw error; });

  assert.equal(res.statusCode, 200);
  assert.equal(state.updateParams[8], 'CLOSED');
  assert.equal(state.updateSql.includes('latitude'), false);
  assert.equal(state.updateSql.includes('longitude'), false);
  assert.equal(state.updateSql.includes('attendance_radius'), false);
});

test('refuses to delete a workshop that has historical records', async () => {
  state.historyCounts = [1, 0, 1];
  state.deleted = 0;
  const res = response();
  await controller.remove(request(), res, (error) => { throw error; });

  assert.equal(res.statusCode, 409);
  assert.equal(state.deleted, 0);
});

test.after(() => {
  if (originalDbModule) require.cache[dbPath] = originalDbModule;
  else delete require.cache[dbPath];
  if (originalNotificationModule) require.cache[notificationPath] = originalNotificationModule;
  else delete require.cache[notificationPath];
});
