'use strict';

const db = require('../config/db');
const notification = require('../services/notificationService');
const geofence = require('../utils/geofence');
const { normalizeRegistrationStatus } = require('../utils/workshopStatus');

function normalizeSqlDateTime(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const normalized = String(value).trim().replace('T', ' ');
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) throw Object.assign(new Error('Invalid date or time format.'), { status: 400 });
  const [, year, month, day, hour, minute, second = '00'] = match;
  const date = new Date(0);
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  date.setUTCHours(Number(hour), Number(minute), Number(second), 0);
  if (Number(year) < 1970 || date.getUTCFullYear() !== Number(year)
    || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)
    || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) {
    throw Object.assign(new Error('Invalid date or time value.'), { status: 400 });
  }
  return `${normalized.length === 16 ? `${normalized}:00` : normalized}`;
}

function normalizeDate(value) {
  const date = String(value ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw Object.assign(new Error('Workshop date must use YYYY-MM-DD.'), { status: 400 });
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw Object.assign(new Error('Workshop date is invalid.'), { status: 400 });
  }
  return date;
}

function normalizeTime(value, fieldName) {
  const time = String(value ?? '').trim();
  const match = time.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3] || 0) > 59) {
    throw Object.assign(new Error(`${fieldName} must be a valid time.`), { status: 400 });
  }
  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
}

function normalizePayload(body, fallbackStatus = 'OPEN') {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 200) {
    throw Object.assign(new Error('Workshop title is required and must be at most 200 characters.'), { status: 400 });
  }
  if (body.description !== undefined && body.description !== null && typeof body.description !== 'string') {
    throw Object.assign(new Error('Workshop description must be text.'), { status: 400 });
  }
  const description = body.description || '';
  if (description.length > 65535) {
    throw Object.assign(new Error('Workshop description is too long.'), { status: 400 });
  }
  const date = normalizeDate(body.workshop_date);
  const startTime = normalizeTime(body.start_time, 'Start time');
  const endTime = normalizeTime(body.end_time, 'End time');
  if (endTime <= startTime) {
    throw Object.assign(new Error('Workshop end time must be later than its start time.'), { status: 400 });
  }
  const attendanceStart = normalizeSqlDateTime(body.attendance_start_time);
  const attendanceEnd = normalizeSqlDateTime(body.attendance_end_time);
  if (Boolean(attendanceStart) !== Boolean(attendanceEnd)) {
    throw Object.assign(new Error('Configure both attendance start and end times, or leave both empty.'), { status: 400 });
  }
  if (attendanceStart && attendanceEnd && attendanceEnd <= attendanceStart) {
    throw Object.assign(new Error('Attendance end time must be later than its start time.'), { status: 400 });
  }
  const venueName = typeof body.venue_name === 'string' && body.venue_name.trim()
    ? body.venue_name.trim()
    : 'College Convocation Hall';
  if (!venueName || venueName.length > 200) {
    throw Object.assign(new Error('Venue name is required and must be at most 200 characters.'), { status: 400 });
  }

  return {
    title,
    description,
    workshopDate: date,
    startTime,
    endTime,
    attendanceStart,
    attendanceEnd,
    venueName,
    registrationStatus: normalizeRegistrationStatus(body.registration_status, fallbackStatus),
  };
}

async function writeAudit(connection, req, action, id, description) {
  await connection.query(
    'INSERT INTO audit_logs(admin_id,action,entity_type,entity_id,description) VALUES(?,?,?,?,?)',
    [req.user.id, action, 'WORKSHOP', id, description]
  );
}

exports.list = async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT w.*,
        (SELECT COUNT(*) FROM workshop_registrations wr
         WHERE wr.workshop_id=w.id AND wr.registration_status='REGISTERED') registrations
       FROM workshops w
       ORDER BY w.workshop_date DESC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
};

exports.get = async (req, res, next) => {
  try {
    const [rows] = await db.query('SELECT * FROM workshops WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: 'Workshop not found.' });
    const workshop = rows[0];
    if (req.user?.role === 'STUDENT') {
      const [registrations] = await db.query(
        "SELECT id FROM workshop_registrations WHERE workshop_id=? AND student_id=? AND registration_status='REGISTERED'",
        [req.params.id, req.user.id]
      );
      workshop.registration_id = registrations[0]?.id || null;
      workshop.registrationStatus = registrations.length ? 'REGISTERED' : 'NOT_REGISTERED';
    }
    res.json(workshop);
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  let connection;
  try {
    const workshop = normalizePayload(req.body || {});
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.query(
      `INSERT INTO workshops
       (title,description,workshop_date,start_time,end_time,attendance_start_time,attendance_end_time,
        venue_name,latitude,longitude,attendance_radius,registration_status)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        workshop.title,
        workshop.description,
        workshop.workshopDate,
        workshop.startTime,
        workshop.endTime,
        workshop.attendanceStart,
        workshop.attendanceEnd,
        workshop.venueName,
        geofence.latitude,
        geofence.longitude,
        geofence.radiusMeters,
        workshop.registrationStatus,
      ]
    );
    await writeAudit(connection, req, 'CREATE', result.insertId, `Created workshop ${workshop.title}`);
    await connection.commit();

    let emailNotifications = { processed: 0, sent: 0, failed: 0 };
    try {
      emailNotifications = await notification.sendWorkshopAnnouncements(result.insertId);
    } catch (error) {
      console.error('[Workshop announcement failed]', result.insertId, error.message);
      emailNotifications.failed = 1;
    }
    res.status(201).json({
      id: result.insertId,
      message: 'Workshop created successfully.',
      workshop: { id: result.insertId, title: workshop.title },
      emailNotifications,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.update = async (req, res, next) => {
  let connection;
  try {
    const workshopId = Number(req.params.id);
    if (!Number.isInteger(workshopId) || workshopId < 1) {
      return res.status(400).json({ message: 'Workshop ID is invalid.' });
    }
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [existing] = await connection.query(
      'SELECT registration_status FROM workshops WHERE id=? FOR UPDATE',
      [workshopId]
    );
    if (!existing.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Workshop not found.' });
    }
    const workshop = normalizePayload(req.body || {}, existing[0].registration_status);
    await connection.query(
      `UPDATE workshops
       SET title=?,description=?,workshop_date=?,start_time=?,end_time=?,attendance_start_time=?,
           attendance_end_time=?,venue_name=?,registration_status=?
       WHERE id=?`,
      [
        workshop.title,
        workshop.description,
        workshop.workshopDate,
        workshop.startTime,
        workshop.endTime,
        workshop.attendanceStart,
        workshop.attendanceEnd,
        workshop.venueName,
        workshop.registrationStatus,
        workshopId,
      ]
    );
    await writeAudit(connection, req, 'UPDATE', workshopId, `Updated workshop ${workshop.title}`);
    await connection.commit();
    res.json({ message: 'Workshop updated successfully.' });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.remove = async (req, res, next) => {
  let connection;
  try {
    const workshopId = Number(req.params.id);
    if (!Number.isInteger(workshopId) || workshopId < 1) {
      return res.status(400).json({ message: 'Workshop ID is invalid.' });
    }
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query('SELECT id,title FROM workshops WHERE id=? FOR UPDATE', [workshopId]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Workshop not found.' });
    }
    const [registrations] = await connection.query(
      'SELECT COUNT(*) AS total FROM workshop_registrations WHERE workshop_id=?',
      [workshopId]
    );
    const [attendance] = await connection.query(
      'SELECT COUNT(*) AS total FROM attendance WHERE workshop_id=?',
      [workshopId]
    );
    const [notifications] = await connection.query(
      'SELECT COUNT(*) AS total FROM email_notifications WHERE workshop_id=?',
      [workshopId]
    );
    if (registrations[0].total || attendance[0].total || notifications[0].total) {
      await connection.rollback();
      return res.status(409).json({
        message: 'This workshop has registration, attendance, or notification history and cannot be deleted.',
      });
    }
    await writeAudit(connection, req, 'DELETE', workshopId, `Deleted workshop ${rows[0].title}`);
    await connection.query('DELETE FROM workshops WHERE id=?', [workshopId]);
    await connection.commit();
    res.json({ message: 'Workshop deleted successfully.' });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
};
