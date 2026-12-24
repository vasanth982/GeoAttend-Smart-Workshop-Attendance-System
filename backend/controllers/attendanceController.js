'use strict';

const db = require('../config/db');
const geofence = require('../utils/geofence');
const { attendanceWindowStatus, kolkataParts, validateLocation } = require('../utils/attendancePolicy');

function attendanceAccuracyLimit() {
  const configured = process.env.LOCATION_ACCURACY_THRESHOLD_METERS;
  return configured === undefined ? 100 : Number(configured);
}

async function validate(req) {
  const body = req.body || {};
  const workshopId = Number(body.workshop_id);
  if (!Number.isInteger(workshopId) || workshopId < 1) {
    return { error: { status: 400, message: 'A valid workshop is required.' } };
  }

  const location = validateLocation(
    body.latitude,
    body.longitude,
    body.accuracy,
    attendanceAccuracyLimit()
  );
  if (location.error) return location;

  const [workshops] = await db.query('SELECT * FROM workshops WHERE id=?', [workshopId]);
  if (!workshops.length) return { error: { status: 404, message: 'Workshop not found.' } };
  const workshop = workshops[0];

  const [registrations] = await db.query(
    "SELECT id FROM workshop_registrations WHERE student_id=? AND workshop_id=? AND registration_status='REGISTERED'",
    [req.user.id, workshopId]
  );
  if (!registrations.length) {
    return { error: { status: 403, message: 'You are not registered for this workshop.' } };
  }

  const [existingAttendance] = await db.query(
    'SELECT id FROM attendance WHERE student_id=? AND workshop_id=?',
    [req.user.id, workshopId]
  );
  if (existingAttendance.length) {
    return { error: { status: 409, message: 'Attendance has already been marked for this workshop.' } };
  }

  const window = attendanceWindowStatus(workshop);
  if (window.state === 'before') {
    return {
      error: {
        status: 403,
        message: 'Attendance has not started yet.',
        openingTime: workshop.attendance_start_time,
      },
    };
  }
  if (window.state !== 'open') {
    return {
      error: {
        status: 403,
        message: 'Attendance is closed or has no valid scheduled attendance window.',
        closingTime: workshop.attendance_end_time,
      },
    };
  }

  return { workshop, location };
}

exports.verifyLocation = async (req, res, next) => {
  try {
    const result = await validate(req);
    if (result.error) return res.status(result.error.status).json(result.error);
    res.json({
      verified: true,
      message: 'Location verified. You are within the Convocation Hall attendance area.',
      distance: Math.round(result.location.distance),
      radius: geofence.radiusMeters,
    });
  } catch (error) {
    next(error);
  }
};

exports.mark = async (req, res, next) => {
  try {
    const result = await validate(req);
    if (result.error) return res.status(result.error.status).json(result.error);
    const { date, time } = kolkataParts();
    const { latitude, longitude, accuracy, distance } = result.location;

    await db.query(
      "INSERT INTO attendance(student_id,workshop_id,latitude,longitude,distance_from_venue,location_accuracy,attendance_date,attendance_time,status) VALUES(?,?,?,?,?,?,?,?, 'PRESENT')",
      [
        req.user.id,
        Number((req.body || {}).workshop_id),
        latitude,
        longitude,
        distance,
        accuracy,
        date,
        time,
      ]
    );
    res.status(201).json({
      message: 'Attendance marked successfully.',
      attendance: {
        student_name: req.user.name,
        student_id: req.user.student_id,
        workshop_name: result.workshop.title,
        attendance_date: date,
        attendance_time: time,
        distance: Math.round(distance),
        status: 'PRESENT',
      },
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Attendance has already been marked.' });
    }
    next(error);
  }
};

exports.student = async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT a.*,w.title workshop_name,u.full_name,u.student_id
       FROM attendance a
       JOIN workshops w ON w.id=a.workshop_id
       JOIN users u ON u.id=a.student_id
       WHERE a.student_id=?
       ORDER BY a.attendance_date DESC,a.attendance_time DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
};

exports.admin = async (req, res, next) => {
  try {
    const { search = '', department = '', workshop = '', date = '', status = '' } = req.query;
    if (String(search).length > 100 || String(department).length > 100) {
      return res.status(400).json({ message: 'Search filters are too long.' });
    }
    if (status && !['PRESENT', 'ABSENT'].includes(String(status).toUpperCase())) {
      return res.status(400).json({ message: 'Attendance status must be PRESENT or ABSENT.' });
    }
    const workshopId = workshop ? Number(workshop) : null;
    if (workshop && (!Number.isInteger(workshopId) || workshopId < 1)) {
      return res.status(400).json({ message: 'Workshop filter is invalid.' });
    }
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
      return res.status(400).json({ message: 'Date filter must use YYYY-MM-DD.' });
    }

    let sql = `SELECT a.*,u.full_name,u.student_id,u.email,u.department,w.title workshop_name
      FROM attendance a
      JOIN users u ON u.id=a.student_id
      JOIN workshops w ON w.id=a.workshop_id
      WHERE 1=1`;
    const params = [];
    if (search) {
      sql += ' AND (u.full_name LIKE ? OR u.student_id LIKE ?)';
      params.push(`%${String(search).trim()}%`, `%${String(search).trim()}%`);
    }
    if (department) {
      sql += ' AND u.department=?';
      params.push(String(department).trim());
    }
    if (workshopId) {
      sql += ' AND w.id=?';
      params.push(workshopId);
    }
    if (date) {
      sql += ' AND a.attendance_date=?';
      params.push(String(date));
    }
    if (status) {
      sql += ' AND a.status=?';
      params.push(String(status).toUpperCase());
    }
    sql += ' ORDER BY a.attendance_date DESC,a.attendance_time DESC';
    const [rows] = await db.query(sql, params);
    res.json(rows);
  } catch (error) {
    next(error);
  }
};

exports.correct = async (req, res, next) => {
  const body = req.body || {};
  const attendanceId = Number(req.params.id);
  const status = String(body.status || '').trim().toUpperCase();
  const reason = String(body.reason || '').trim();
  if (!Number.isInteger(attendanceId) || attendanceId < 1) {
    return res.status(400).json({ message: 'Attendance record ID is invalid.' });
  }
  if (!['PRESENT', 'ABSENT'].includes(status) || !reason || reason.length > 1000) {
    return res.status(400).json({ message: 'Choose PRESENT or ABSENT and provide a reason of at most 1000 characters.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query(
      'SELECT id,status FROM attendance WHERE id=? FOR UPDATE',
      [attendanceId]
    );
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Attendance record not found.' });
    }
    await connection.query('UPDATE attendance SET status=? WHERE id=?', [status, attendanceId]);
    await connection.query(
      'INSERT INTO audit_logs(admin_id,action,entity_type,entity_id,description) VALUES(?,?,?,?,?)',
      [req.user.id, 'CORRECT', 'ATTENDANCE', attendanceId, reason]
    );
    await connection.commit();
    res.json({ message: 'Attendance corrected and audit logged.', status });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.schedule = async (req, res, next) => {
  try {
    const workshopId = Number(req.params.id);
    if (!Number.isInteger(workshopId) || workshopId < 1) {
      return res.status(400).json({ message: 'Workshop ID is invalid.' });
    }
    const [rows] = await db.query(
      'SELECT id,title,workshop_date,attendance_start_time,attendance_end_time FROM workshops WHERE id=?',
      [workshopId]
    );
    if (!rows.length) return res.status(404).json({ message: 'Workshop not found.' });
    const workshop = rows[0];
    const window = attendanceWindowStatus(workshop);
    res.json({
      workshopId: workshop.id,
      state: window.state,
      canMark: window.state === 'open',
      message: window.state === 'before'
        ? 'Attendance has not started yet.'
        : window.state === 'open'
          ? 'Attendance is open.'
          : 'Attendance is closed or has no valid schedule.',
      openingTime: workshop.attendance_start_time,
      closingTime: workshop.attendance_end_time,
      workshopDate: workshop.workshop_date,
      latitude: geofence.latitude,
      longitude: geofence.longitude,
      radius: geofence.radiusMeters,
    });
  } catch (error) {
    next(error);
  }
};
