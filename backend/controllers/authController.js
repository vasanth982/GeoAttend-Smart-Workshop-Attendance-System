'use strict';

const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { validateJwtSecret } = require('../config/authConfig');
const { normalizeEmail, validatePassword } = require('../utils/inputValidation');

function requiredText(value, field, maxLength) {
  if (typeof value !== 'string') {
    throw Object.assign(new Error(`${field} is required.`), { status: 400 });
  }
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw Object.assign(new Error(`${field} is required and must be at most ${maxLength} characters.`), { status: 400 });
  }
  return normalized;
}

function sign(user) {
  return jwt.sign(
    { id: user.id },
    validateJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

function safeUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    student_id: user.student_id,
    email: user.email,
    role: user.role,
  };
}

exports.register = async (req, res, next) => {
  try {
    const body = req.body || {};
    const fullName = requiredText(body.full_name, 'Full name', 100);
    const studentId = requiredText(body.student_id, 'Student ID', 50);
    const email = normalizeEmail(body.email);
    if (!email) return res.status(400).json({ message: 'A valid email address is required.' });
    const password = validatePassword(body.password, { newPassword: true });
    const phone = body.phone ? requiredText(body.phone, 'Phone', 15) : null;
    const department = body.department ? requiredText(body.department, 'Department', 100) : null;
    const year = body.year_of_study ? requiredText(body.year_of_study, 'Year of study', 20) : null;

    const [[emailRows], [studentRows]] = await Promise.all([
      db.query('SELECT id FROM users WHERE email=? LIMIT 1', [email]),
      db.query('SELECT id FROM users WHERE student_id=? LIMIT 1', [studentId]),
    ]);
    if (emailRows.length || studentRows.length) {
      return res.status(409).json({ message: 'Email or student ID already registered.' });
    }

    const hash = await bcrypt.hash(password, 12);
    const [result] = await db.query(
      "INSERT INTO users(full_name,student_id,email,phone,department,year_of_study,password,role) VALUES(?,?,?,?,?,?,?,'STUDENT')",
      [fullName, studentId, email, phone, department, year, hash]
    );
    const user = {
      id: result.insertId,
      full_name: fullName,
      student_id: studentId,
      email,
      role: 'STUDENT',
    };
    res.status(201).json({ message: 'Registration successful.', token: sign(user), user });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Email or student ID already registered.' });
    }
    next(error);
  }
};

async function login(req, res, next, role) {
  try {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    if (!email) return res.status(400).json({ message: 'A valid email address is required.' });
    const password = validatePassword(body.password);
    const [rows] = await db.query('SELECT * FROM users WHERE email=? AND role=? LIMIT 1', [email, role]);
    if (!rows.length || !await bcrypt.compare(password, rows[0].password)) {
      return res.status(401).json({ message: role === 'ADMIN' ? 'Invalid admin credentials.' : 'Invalid email or password.' });
    }
    const user = safeUser(rows[0]);
    res.json({ token: sign(user), user });
  } catch (error) {
    next(error);
  }
}

exports.login = (req, res, next) => login(req, res, next, 'STUDENT');
exports.adminLogin = (req, res, next) => login(req, res, next, 'ADMIN');

exports.me = async (req, res, next) => {
  try {
    const [rows] = await db.query(
      'SELECT id,full_name,student_id,email,phone,department,year_of_study,role,created_at FROM users WHERE id=?',
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'User not found.' });
    res.json({ user: rows[0] });
  } catch (error) {
    next(error);
  }
};
