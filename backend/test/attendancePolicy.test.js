'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const geofence = require('../utils/geofence');
const {
  attendanceWindowStatus,
  kolkataParts,
  parseKolkataDateTime,
  validateLocation,
} = require('../utils/attendancePolicy');

test('accepts a precise location at the fixed Convocation Hall', () => {
  const result = validateLocation(geofence.latitude, geofence.longitude, 5);
  assert.equal(result.error, undefined);
  assert.equal(result.distance, 0);
  assert.equal(result.radius, 100);
});

test('rejects locations beyond the fixed 100-metre boundary', () => {
  const latitude = geofence.latitude + (101 / 111194.9);
  const result = validateLocation(latitude, geofence.longitude, 0);
  assert.equal(result.error.status, 403);
  assert.equal(result.error.radius, 100);
});

test('accounts for reported accuracy at the geofence edge', () => {
  const latitude = geofence.latitude + (80 / 111194.9);
  const result = validateLocation(latitude, geofence.longitude, 25);
  assert.equal(result.error.status, 403);
});

test('rejects missing coordinates and inaccurate GPS readings', () => {
  assert.equal(validateLocation('', geofence.longitude, 1).error.status, 400);
  assert.equal(validateLocation(geofence.latitude, geofence.longitude, 101).error.status, 400);
  assert.equal(validateLocation(91, geofence.longitude, 1).error.status, 400);
});

test('interprets SQL datetimes as Asia/Kolkata local time', () => {
  assert.equal(
    parseKolkataDateTime('2026-12-24 12:00:00'),
    Date.parse('2026-12-24T06:30:00.000Z')
  );
  assert.equal(parseKolkataDateTime('2026-02-30 12:00:00'), null);
});

test('requires a valid attendance window and applies both boundaries', () => {
  const start = parseKolkataDateTime('2026-12-24 12:00:00');
  const end = parseKolkataDateTime('2026-12-24 13:00:00');
  const workshop = {
    attendance_start_time: '2026-12-24 12:00:00',
    attendance_end_time: '2026-12-24 13:00:00',
  };
  assert.equal(attendanceWindowStatus(workshop, start - 1).state, 'before');
  assert.equal(attendanceWindowStatus(workshop, start).state, 'open');
  assert.equal(attendanceWindowStatus(workshop, end).state, 'open');
  assert.equal(attendanceWindowStatus(workshop, end + 1).state, 'closed');
  assert.equal(attendanceWindowStatus({ ...workshop, attendance_end_time: '' }, start).state, 'closed');
  assert.equal(attendanceWindowStatus({ ...workshop, attendance_end_time: '2026-12-24 11:00:00' }, start).state, 'closed');
});

test('formats current timestamps in Asia/Kolkata', () => {
  assert.deepEqual(kolkataParts(Date.parse('2026-12-24T06:30:00.000Z')), {
    date: '2026-12-24',
    time: '12:00:00',
  });
});
