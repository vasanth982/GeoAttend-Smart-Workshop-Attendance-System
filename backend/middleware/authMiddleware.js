'use strict';

const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { validateJwtSecret } = require('../config/authConfig');

async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  let tokenUser;
  try {
    tokenUser = jwt.verify(header.slice(7), validateJwtSecret());
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session.' });
  }

  try {
    const [rows] = await db.query(
      'SELECT id,full_name,student_id,email,role FROM users WHERE id=?',
      [tokenUser.id]
    );
    if (!rows.length) return res.status(401).json({ message: 'Account is no longer available.' });
    req.user = {
      id: rows[0].id,
      name: rows[0].full_name,
      student_id: rows[0].student_id,
      email: rows[0].email,
      role: rows[0].role,
    };
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = authenticate;
