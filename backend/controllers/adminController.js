'use strict';

const db = require('../config/db');
const bcrypt = require('bcryptjs');
const { normalizeEmail, validatePassword } = require('../utils/inputValidation');

function textField(value, name, limit, { optional = false } = {}) {
  if (optional && (value === undefined || value === null || String(value).trim() === '')) return null;
  if (typeof value !== 'string') {
    throw Object.assign(new Error(`${name} is required.`), { status: 400 });
  }
  const text = value.trim();
  if (!text || text.length > limit) {
    throw Object.assign(new Error(`${name} is required and must be at most ${limit} characters.`), { status: 400 });
  }
  return text;
}

async function writeAudit(connection, req, action, entityType, id, description) {
  await connection.query(
    'INSERT INTO audit_logs(admin_id,action,entity_type,entity_id,description) VALUES(?,?,?,?,?)',
    [req.user.id, action, entityType, id, description]
  );
}

exports.dashboard = async (req, res, next) => {
  try {
    const [[students], [present], [registrations], [workshops], [pending]] = await Promise.all([
      db.query("SELECT COUNT(*) total FROM users WHERE role='STUDENT'"),
      db.query("SELECT COUNT(*) total FROM attendance WHERE status='PRESENT'"),
      db.query("SELECT COUNT(*) total FROM workshop_registrations WHERE registration_status='REGISTERED'"),
      db.query('SELECT COUNT(*) total FROM workshops'),
      db.query("SELECT COUNT(*) total FROM email_notifications WHERE email_status='PENDING'"),
    ]);
    const totalPresent = Number(present[0].total);
    const totalRegistrations = Number(registrations[0].total);
    const [departments] = await db.query(
      "SELECT department,COUNT(*) count FROM users WHERE role='STUDENT' GROUP BY department"
    );
    const [workshopStats] = await db.query(
      `SELECT w.title name,
        COUNT(DISTINCT CASE WHEN wr.registration_status='REGISTERED' THEN wr.student_id END) registered,
        COUNT(DISTINCT CASE WHEN a.status='PRESENT' THEN a.student_id END) present
       FROM workshops w
       LEFT JOIN workshop_registrations wr ON wr.workshop_id=w.id
       LEFT JOIN attendance a ON a.workshop_id=w.id
       GROUP BY w.id,w.title`
    );
    const [daily] = await db.query(
      'SELECT attendance_date date,COUNT(*) count FROM attendance GROUP BY attendance_date ORDER BY attendance_date DESC LIMIT 7'
    );
    res.json({
      cards: {
        students: Number(students[0].total),
        present: totalPresent,
        absent: Math.max(totalRegistrations - totalPresent, 0),
        attendancePercentage: totalRegistrations
          ? Math.round((totalPresent / totalRegistrations) * 100)
          : 0,
        workshops: Number(workshops[0].total),
        pendingEmails: Number(pending[0].total),
      },
      departments,
      workshopStats,
      daily,
    });
  } catch (error) {
    next(error);
  }
};

exports.students = async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const department = String(req.query.department || '').trim();
    const year = String(req.query.year || '').trim();
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 10);
    if (search.length > 100 || department.length > 100 || year.length > 20
      || !Number.isInteger(page) || page < 1
      || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ message: 'Student filters or pagination values are invalid.' });
    }
    let where = " WHERE role='STUDENT'";
    const params = [];
    if (search) {
      where += ' AND (full_name LIKE ? OR student_id LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }
    if (department) {
      where += ' AND department=?';
      params.push(department);
    }
    if (year) {
      where += ' AND year_of_study=?';
      params.push(year);
    }
    const offset = (page - 1) * limit;
    const [rows] = await db.query(
      `SELECT id,full_name,student_id,email,phone,department,year_of_study,created_at
       FROM users${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const [[count]] = await db.query(`SELECT COUNT(*) total FROM users${where}`, params);
    res.json({ rows, total: Number(count.total), page, limit });
  } catch (error) {
    next(error);
  }
};

exports.addStudent = async (req, res, next) => {
  let connection;
  try {
    const body = req.body || {};
    const fullName = textField(body.full_name, 'Full name', 100);
    const studentId = textField(body.student_id, 'Student ID', 50, { optional: true });
    const email = normalizeEmail(body.email);
    if (!email) return res.status(400).json({ message: 'A valid email address is required.' });
    const password = validatePassword(body.password, { newPassword: true });
    const phone = textField(body.phone, 'Phone', 15, { optional: true });
    const department = textField(body.department, 'Department', 100, { optional: true });
    const year = textField(body.year_of_study, 'Year of study', 20, { optional: true });
    const hash = await bcrypt.hash(password, 12);
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [result] = await connection.query(
      "INSERT INTO users(full_name,student_id,email,phone,department,year_of_study,password,role) VALUES(?,?,?,?,?,?,?,'STUDENT')",
      [fullName, studentId, email, phone, department, year, hash]
    );
    await writeAudit(connection, req, 'CREATE', 'STUDENT', result.insertId, `Added student ${fullName}`);
    await connection.commit();
    res.status(201).json({ message: 'Student added.' });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email or student ID already exists.' });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.updateStudent = async (req, res, next) => {
  let connection;
  try {
    const body = req.body || {};
    const studentIdParam = Number(req.params.id);
    if (!Number.isInteger(studentIdParam) || studentIdParam < 1) {
      return res.status(400).json({ message: 'Student ID is invalid.' });
    }
    const fullName = textField(body.full_name, 'Full name', 100);
    const studentId = textField(body.student_id, 'Student ID', 50, { optional: true });
    const email = normalizeEmail(body.email);
    if (!email) return res.status(400).json({ message: 'A valid email address is required.' });
    const phone = textField(body.phone, 'Phone', 15, { optional: true });
    const department = textField(body.department, 'Department', 100, { optional: true });
    const year = textField(body.year_of_study, 'Year of study', 20, { optional: true });
    const password = body.password ? validatePassword(body.password, { newPassword: true }) : null;
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [existing] = await connection.query(
      "SELECT id FROM users WHERE id=? AND role='STUDENT' FOR UPDATE",
      [studentIdParam]
    );
    if (!existing.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Student not found.' });
    }
    const values = [fullName, studentId, email, phone, department, year];
    let sql = 'UPDATE users SET full_name=?,student_id=?,email=?,phone=?,department=?,year_of_study=?';
    if (password) {
      sql += ',password=?';
      values.push(await bcrypt.hash(password, 12));
    }
    sql += " WHERE id=? AND role='STUDENT'";
    values.push(studentIdParam);
    await connection.query(sql, values);
    await writeAudit(connection, req, 'UPDATE', 'STUDENT', studentIdParam, `Updated student ${fullName}`);
    await connection.commit();
    res.json({ message: 'Student updated.' });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email or student ID already exists.' });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.deleteStudent = async (req, res, next) => {
  let connection;
  try {
    const studentId = Number(req.params.id);
    if (!Number.isInteger(studentId) || studentId < 1) {
      return res.status(400).json({ message: 'Student ID is invalid.' });
    }
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [students] = await connection.query(
      "SELECT id,full_name FROM users WHERE id=? AND role='STUDENT' FOR UPDATE",
      [studentId]
    );
    if (!students.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Student not found.' });
    }
    const [registrations] = await connection.query(
      'SELECT COUNT(*) AS total FROM workshop_registrations WHERE student_id=?',
      [studentId]
    );
    const [attendance] = await connection.query(
      'SELECT COUNT(*) AS total FROM attendance WHERE student_id=?',
      [studentId]
    );
    const [notifications] = await connection.query(
      'SELECT COUNT(*) AS total FROM email_notifications WHERE student_id=?',
      [studentId]
    );
    if (registrations[0].total || attendance[0].total || notifications[0].total) {
      await connection.rollback();
      return res.status(409).json({
        message: 'This student has registration, attendance, or notification history and cannot be deleted.',
      });
    }
    await writeAudit(connection, req, 'DELETE', 'STUDENT', studentId, `Deleted student ${students[0].full_name}`);
    await connection.query("DELETE FROM users WHERE id=? AND role='STUDENT'", [studentId]);
    await connection.commit();
    res.json({ message: 'Student deleted.' });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.addWorkshopStudent = async (req, res, next) => {
  let connection;
  try {
    const body = req.body || {};
    const workshopId = Number(req.params.id);
    const studentId = Number(body.student_id);
    if (!Number.isInteger(workshopId) || workshopId < 1
      || !Number.isInteger(studentId) || studentId < 1) {
      return res.status(400).json({ message: 'Workshop and student IDs must be positive integers.' });
    }
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [workshops] = await connection.query('SELECT id FROM workshops WHERE id=? FOR UPDATE', [workshopId]);
    const [students] = await connection.query(
      "SELECT id FROM users WHERE id=? AND role='STUDENT' FOR UPDATE",
      [studentId]
    );
    if (!workshops.length || !students.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Workshop or student account was not found.' });
    }
    await connection.query(
      `INSERT INTO workshop_registrations(student_id,workshop_id,registration_status)
       VALUES(?,?,'REGISTERED')
       ON DUPLICATE KEY UPDATE registration_status='REGISTERED',registration_date=CURRENT_TIMESTAMP`,
      [studentId, workshopId]
    );
    await writeAudit(connection, req, 'REGISTER', 'WORKSHOP_STUDENT', workshopId, `Added student ${studentId} to workshop`);
    await connection.commit();
    res.status(201).json({ message: 'Student added to workshop.' });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.removeWorkshopStudent = async (req, res, next) => {
  let connection;
  try {
    const workshopId = Number(req.params.id);
    const studentId = Number(req.params.studentId);
    if (!Number.isInteger(workshopId) || workshopId < 1
      || !Number.isInteger(studentId) || studentId < 1) {
      return res.status(400).json({ message: 'Workshop and student IDs must be positive integers.' });
    }
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [registrations] = await connection.query(
      "SELECT id FROM workshop_registrations WHERE workshop_id=? AND student_id=? AND registration_status='REGISTERED' FOR UPDATE",
      [workshopId, studentId]
    );
    if (!registrations.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Active workshop registration not found.' });
    }
    await connection.query(
      "UPDATE workshop_registrations SET registration_status='REMOVED' WHERE id=?",
      [registrations[0].id]
    );
    await writeAudit(connection, req, 'UNREGISTER', 'WORKSHOP_STUDENT', workshopId, `Removed student ${studentId} from workshop`);
    await connection.commit();
    res.json({ message: 'Student removed from workshop.' });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.workshopStudents = async (req, res, next) => {
  try {
    const workshopId = Number(req.params.id);
    if (!Number.isInteger(workshopId) || workshopId < 1) {
      return res.status(400).json({ message: 'Workshop ID is invalid.' });
    }
    const [rows] = await db.query(
      `SELECT u.id,u.full_name,u.student_id,u.email,u.department,u.year_of_study,wr.registration_status
       FROM workshop_registrations wr
       JOIN users u ON u.id=wr.student_id
       WHERE wr.workshop_id=?
       ORDER BY u.full_name`,
      [workshopId]
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
};
