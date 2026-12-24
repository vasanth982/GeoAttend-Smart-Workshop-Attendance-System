-- GeoAttend migration 001
-- MySQL 8
-- Adds notification types and per-type uniqueness for email notifications.
-- Safe to rerun; already-correct columns and indexes are left unchanged.

USE geoattend_db;

DELIMITER //

DROP PROCEDURE IF EXISTS migrate_001_add_email_notification_type //

CREATE PROCEDURE migrate_001_add_email_notification_type()
BEGIN
  IF DATABASE() IS NULL OR DATABASE() <> 'geoattend_db' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 001 requires the geoattend_db database';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 001 requires email_notifications';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
      AND COLUMN_NAME = 'notification_type'
  ) THEN
    ALTER TABLE email_notifications
      ADD COLUMN notification_type VARCHAR(40) NOT NULL
        DEFAULT 'ATTENDANCE_REMINDER'
      AFTER email_status;
  ELSEIF NOT EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
      AND COLUMN_NAME = 'notification_type'
      AND DATA_TYPE = 'varchar'
      AND CHARACTER_MAXIMUM_LENGTH = 40
      AND IS_NULLABLE = 'NO'
      AND COLUMN_DEFAULT = 'ATTENDANCE_REMINDER'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM email_notifications
      WHERE notification_type IS NOT NULL
        AND CHAR_LENGTH(notification_type) > 40
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'notification_type values exceed the migration column length';
    END IF;
    IF EXISTS (
      SELECT 1 FROM email_notifications
      WHERE notification_type IS NULL OR notification_type = ''
    ) THEN
      UPDATE email_notifications
      SET notification_type = 'ATTENDANCE_REMINDER'
      WHERE notification_type IS NULL OR notification_type = '';
    END IF;
    ALTER TABLE email_notifications
      MODIFY COLUMN notification_type VARCHAR(40) NOT NULL
        DEFAULT 'ATTENDANCE_REMINDER';
  END IF;

  IF EXISTS (
    SELECT 1 FROM email_notifications
    WHERE notification_type IS NULL OR notification_type = ''
  ) THEN
    UPDATE email_notifications
    SET notification_type = 'ATTENDANCE_REMINDER'
    WHERE notification_type IS NULL OR notification_type = '';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
      AND COLUMN_NAME = 'recipient_email'
      AND DATA_TYPE = 'varchar'
      AND CHARACTER_MAXIMUM_LENGTH = 190
      AND IS_NULLABLE = 'NO'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM email_notifications
      WHERE recipient_email IS NULL OR CHAR_LENGTH(recipient_email) > 190
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'recipient_email values cannot be preserved as VARCHAR(190) NOT NULL';
    END IF;
    ALTER TABLE email_notifications
      MODIFY COLUMN recipient_email VARCHAR(190) NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
      AND COLUMN_NAME = 'subject'
      AND DATA_TYPE = 'varchar'
      AND CHARACTER_MAXIMUM_LENGTH = 255
      AND IS_NULLABLE = 'NO'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM email_notifications
      WHERE subject IS NULL OR CHAR_LENGTH(subject) > 255
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'subject values cannot be preserved as VARCHAR(255) NOT NULL';
    END IF;
    ALTER TABLE email_notifications
      MODIFY COLUMN subject VARCHAR(255) NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
      AND COLUMN_NAME = 'email_status'
      AND COLUMN_TYPE = 'enum(''PENDING'',''SENT'',''FAILED'')'
      AND IS_NULLABLE = 'NO'
      AND COLUMN_DEFAULT = 'PENDING'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM email_notifications
      WHERE email_status IS NULL
        OR email_status NOT IN ('PENDING','SENT','FAILED')
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'email_status contains values outside the supported enum';
    END IF;
    ALTER TABLE email_notifications
      MODIFY COLUMN email_status
        ENUM('PENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (
      SELECT
        INDEX_NAME,
        NON_UNIQUE,
        COUNT(*) AS column_count,
        GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS indexed_columns
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'email_notifications'
        AND INDEX_NAME = 'uq_absence_notification'
      GROUP BY INDEX_NAME, NON_UNIQUE
    ) AS legacy_index
    WHERE legacy_index.NON_UNIQUE = 0
      AND legacy_index.column_count = 2
      AND legacy_index.indexed_columns = 'student_id,workshop_id'
  ) THEN
    ALTER TABLE email_notifications DROP INDEX uq_absence_notification;
  ELSEIF EXISTS (
    SELECT 1
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
      AND INDEX_NAME = 'uq_absence_notification'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'uq_absence_notification exists with an unexpected definition';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM (
      SELECT
        INDEX_NAME,
        NON_UNIQUE,
        COUNT(*) AS column_count,
        GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS indexed_columns
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'email_notifications'
        AND INDEX_NAME = 'uq_notification_student_workshop_type'
      GROUP BY INDEX_NAME, NON_UNIQUE
    ) AS target_index
    WHERE target_index.NON_UNIQUE = 0
      AND target_index.column_count = 3
      AND target_index.indexed_columns = 'student_id,workshop_id,notification_type'
  ) THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'email_notifications'
        AND INDEX_NAME = 'uq_notification_student_workshop_type'
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'uq_notification_student_workshop_type exists with an unexpected definition';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM email_notifications
      GROUP BY student_id, workshop_id, notification_type
      HAVING COUNT(*) > 1
    ) THEN
      SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Duplicate notification type rows prevent the required unique index';
    END IF;

    ALTER TABLE email_notifications
      ADD UNIQUE KEY uq_notification_student_workshop_type
        (student_id, workshop_id, notification_type);
  END IF;
END //

DELIMITER ;

CALL migrate_001_add_email_notification_type();
DROP PROCEDURE migrate_001_add_email_notification_type();
