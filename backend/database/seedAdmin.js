'use strict';

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function seedAdmin() {
  const configuredEmail = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!configuredEmail || !password || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Set a valid ADMIN_EMAIL and an 8-72 byte ADMIN_PASSWORD in backend/.env.');
  }
  const email = configuredEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) {
    throw new Error('ADMIN_EMAIL must be a valid email address of at most 100 characters.');
  }

  const useSsl = String(process.env.DB_SSL || '').trim().toLowerCase() === 'true';
  const sslConfig = useSsl
    ? {
        rejectUnauthorized: true,
        ...(process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA.replace(/\\n/g, '\n') } : {}),
      }
    : undefined;

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'geoattend_db',
    ...(sslConfig ? { ssl: sslConfig } : {}),
  });
  try {
    await connection.beginTransaction();
    const [admins] = await connection.query(
      "SELECT id,email FROM users WHERE role='ADMIN' FOR UPDATE"
    );
    const [accounts] = await connection.query(
      'SELECT id,role FROM users WHERE LOWER(email)=? LIMIT 1 FOR UPDATE',
      [email]
    );

    if (admins.length) {
      if (admins.length === 1 && accounts[0]?.role === 'ADMIN' && accounts[0].id === admins[0].id) {
        await connection.commit();
        console.log('The designated administrator already exists; no account was changed.');
        return;
      }
      throw new Error('An administrator already exists or the configured email belongs to another account. No account was changed.');
    }
    if (accounts.length) {
      throw new Error('The configured administrator email belongs to an existing non-admin account. No account was changed.');
    }

    const hash = await bcrypt.hash(password, 12);
    await connection.query(
      "INSERT INTO users(full_name,student_id,email,password,role) VALUES(?,NULL,?,?,'ADMIN')",
      ['GeoAttend Administrator', email, hash]
    );
    await connection.commit();
    console.log('The designated administrator was created.');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

seedAdmin().catch((error) => {
  console.error('Administrator seed stopped:', error.code || error.name, error.message);
  process.exitCode = 1;
});
