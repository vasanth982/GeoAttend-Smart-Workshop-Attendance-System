'use strict';

const db = require('../config/db');

exports.profile = async (req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT id,full_name,student_id,email,phone,department,year_of_study,role,created_at FROM users WHERE id=?',
      [req.user.id]
    );
    res.json(rows[0] || null);
  } catch (error) {
    next(error);
  }
};

exports.workshops = async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT w.*,
        wr.id registration_id,
        CASE WHEN wr.id IS NULL THEN 'NOT_REGISTERED' ELSE 'REGISTERED' END registrationStatus,
        (SELECT COUNT(*) FROM attendance a
         WHERE a.workshop_id=w.id AND a.student_id=? AND a.status='PRESENT') attended
       FROM workshops w
       LEFT JOIN workshop_registrations wr
         ON wr.workshop_id=w.id AND wr.student_id=? AND wr.registration_status='REGISTERED'
       ORDER BY w.workshop_date DESC,w.start_time ASC`,
      [req.user.id, req.user.id]
    );
    res.json({ success: true, workshops: rows });
  } catch (error) {
    next(error);
  }
};

exports.registerWorkshop = async (req, res, next) => {
  let connection;
  try {
    const workshopId = Number(req.params.id);
    if (!Number.isInteger(workshopId) || workshopId < 1) {
      return res.status(400).json({ message: 'Workshop ID is invalid.' });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();
    const [workshops] = await connection.query(
      'SELECT registration_status FROM workshops WHERE id=? FOR UPDATE',
      [workshopId]
    );
    if (!workshops.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Workshop not found.' });
    }
    if (workshops[0].registration_status !== 'OPEN') {
      await connection.rollback();
      return res.status(400).json({ message: 'Registration for this workshop is currently closed.' });
    }

    const [registrations] = await connection.query(
      'SELECT id,registration_status FROM workshop_registrations WHERE student_id=? AND workshop_id=? FOR UPDATE',
      [req.user.id, workshopId]
    );
    if (registrations[0]?.registration_status === 'REGISTERED') {
      await connection.rollback();
      return res.status(409).json({ message: 'You are already registered for this workshop.' });
    }
    if (registrations.length) {
      await connection.query(
        "UPDATE workshop_registrations SET registration_status='REGISTERED',registration_date=CURRENT_TIMESTAMP WHERE id=?",
        [registrations[0].id]
      );
    } else {
      await connection.query(
        "INSERT INTO workshop_registrations(student_id,workshop_id,registration_status) VALUES(?,?,'REGISTERED')",
        [req.user.id, workshopId]
      );
    }

    await connection.commit();
    res.status(201).json({ message: 'Workshop registration successful.' });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'You are already registered for this workshop.' });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.attendance = async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT a.*,w.title workshop_name,w.venue_name
       FROM attendance a
       JOIN workshops w ON w.id=a.workshop_id
       WHERE a.student_id=?
       ORDER BY a.attendance_date DESC,a.attendance_time DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
};
