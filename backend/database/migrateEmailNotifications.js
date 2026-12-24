'use strict';

const fs = require('fs');
const path = require('path');

const migrationFiles = [
  '001_add_email_notification_type.sql',
  '002_drop_legacy_notification_unique.sql',
];
const migrationsDir = path.join(__dirname, 'migrations');

function readMigrations() {
  return migrationFiles.map((name) => ({
    name,
    sql: fs.readFileSync(path.join(migrationsDir, name), 'utf8'),
  }));
}

function validateMigrations() {
  const migrations = readMigrations();
  const [first, second] = migrations;
  const checks = [
    ['migration files are present and ordered', first.name.startsWith('001_') && second.name.startsWith('002_')],
    ['migration 001 is guarded for the expected database and table',
      first.sql.includes("DATABASE() <> 'geoattend_db'")
      && first.sql.includes('Migration 001 requires email_notifications')],
    ['migration 001 conditionally preserves existing notification schema',
      first.sql.includes("COLUMN_NAME = 'notification_type'")
      && first.sql.includes('uq_notification_student_workshop_type')
      && first.sql.includes('Duplicate notification type rows prevent the required unique index')],
    ['migration 002 checks the required three-column index before any drop',
      second.sql.indexOf('Expected three-column notification unique index is missing or incorrect')
        < second.sql.indexOf('ALTER TABLE email_notifications DROP INDEX student_id')],
    ['migration 002 drops only the named legacy index',
      (second.sql.match(/DROP\s+INDEX/gi) || []).length === 1
      && /ALTER TABLE email_notifications DROP INDEX student_id;/i.test(second.sql)
      && /indexed_columns = 'student_id,workshop_id'/.test(second.sql)],
    ['migration 002 does not change notification records or foreign keys',
      !/^\s*(?:INSERT|UPDATE|DELETE|TRUNCATE)\b/im.test(second.sql)
      && !/^\s*ALTER\s+TABLE[\s\S]*?(?:FOREIGN KEY|DROP FOREIGN|ADD CONSTRAINT)/im.test(second.sql)],
    ['migration SQL delimiters are structurally complete',
      migrations.every((migration) => splitSqlStatements(migration.sql).length > 0)],
  ];
  const failed = checks.filter(([, passed]) => !passed);
  for (const [label, passed] of checks) console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
  if (failed.length) throw new Error('Migration validation failed.');
  return migrations;
}

function splitSqlStatements(source) {
  let delimiter = ';';
  let buffer = '';
  const statements = [];
  for (const line of source.split(/\r?\n/)) {
    const delimiterDirective = line.match(/^\s*DELIMITER\s+(\S+)\s*$/i);
    if (delimiterDirective) {
      delimiter = delimiterDirective[1];
      continue;
    }
    buffer += `${line}\n`;
    let delimiterIndex = buffer.indexOf(delimiter);
    while (delimiterIndex !== -1) {
      const statement = buffer.slice(0, delimiterIndex).trim();
      if (statement) statements.push(statement);
      buffer = buffer.slice(delimiterIndex + delimiter.length);
      delimiterIndex = buffer.indexOf(delimiter);
    }
  }
  if (buffer.trim()) throw new Error('SQL migration contains an unterminated statement.');
  return statements;
}

async function runMigration(connection, migration) {
  for (const statement of splitSqlStatements(migration.sql)) {
    await connection.query(statement);
  }
}

async function databaseSnapshot(connection) {
  const [[count]] = await connection.query('SELECT COUNT(*) AS total FROM email_notifications');
  const [foreignKeys] = await connection.query(
    `SELECT CONSTRAINT_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_notifications'
       AND REFERENCED_TABLE_NAME IS NOT NULL
     ORDER BY CONSTRAINT_NAME,COLUMN_NAME`
  );
  return { notificationCount: Number(count.total), foreignKeys };
}

async function applyMigrations() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const mysql = require('mysql2/promise');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'geoattend_db',
  });
  try {
    const [[database]] = await connection.query('SELECT DATABASE() AS database_name');
    if (database.database_name !== 'geoattend_db') {
      throw new Error('Migration stopped: the connected database is not geoattend_db.');
    }
    const [tables] = await connection.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES
       WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_notifications'`
    );
    if (!tables.length) throw new Error('Migration stopped: email_notifications does not exist.');

    const before = await databaseSnapshot(connection);
    for (const migration of validateMigrations()) await runMigration(connection, migration);
    const after = await databaseSnapshot(connection);
    if (before.notificationCount !== after.notificationCount) {
      throw new Error('Migration verification failed: notification record count changed.');
    }
    if (JSON.stringify(before.foreignKeys) !== JSON.stringify(after.foreignKeys)) {
      throw new Error('Migration verification failed: notification foreign keys changed.');
    }
    console.log('PASS migrations applied; notification count and foreign keys are unchanged.');
  } finally {
    await connection.end();
  }
}

if (process.argv.includes('--validate-only')) {
  try {
    validateMigrations();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
} else if (process.argv.includes('--apply')) {
  applyMigrations().catch((error) => {
    console.error('Migration stopped:', error.code || error.name, error.message);
    process.exitCode = 1;
  });
} else {
  console.error('No database changes were made. Use --validate-only to inspect or --apply after backup and approval.');
  process.exitCode = 1;
}
