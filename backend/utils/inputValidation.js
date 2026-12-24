'use strict';

function normalizeEmail(value, maxLength = 100) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > maxLength || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function validatePassword(value, { newPassword = false } = {}) {
  if (typeof value !== 'string' || !value || value.length > 128) {
    throw Object.assign(new Error('A valid password is required.'), { status: 400 });
  }
  if (newPassword && (value.length < 8 || Buffer.byteLength(value, 'utf8') > 72)) {
    throw Object.assign(new Error('Password must be at least 8 characters and at most 72 UTF-8 bytes.'), { status: 400 });
  }
  return value;
}

module.exports = { normalizeEmail, validatePassword };
