-- GeoAttend migration 002
-- MySQL 8
-- Removes only the obsolete unique key on (student_id, workshop_id).
-- The existing notification-type unique key and foreign keys are retained.
-- Safe to rerun after successful application.

DELIMITER //

DROP PROCEDURE IF EXISTS migrate_002_drop_legacy_notification_unique //

CREATE PROCEDURE migrate_002_drop_legacy_notification_unique()
BEGIN
  IF DATABASE() IS NULL OR DATABASE() <> 'geoattend_db' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 002 requires the geoattend_db database to be selected';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration 002 requires email_notifications';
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
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Expected three-column notification unique index is missing or incorrect';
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
        AND INDEX_NAME = 'student_id'
      GROUP BY INDEX_NAME, NON_UNIQUE
    ) AS legacy_index
    WHERE legacy_index.NON_UNIQUE = 0
      AND legacy_index.column_count = 2
      AND legacy_index.indexed_columns = 'student_id,workshop_id'
  ) THEN
    ALTER TABLE email_notifications DROP INDEX student_id;
  ELSEIF EXISTS (
    SELECT 1
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'email_notifications'
      AND INDEX_NAME = 'student_id'
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Index student_id exists but does not match the expected legacy definition';
  END IF;
END //

DELIMITER ;

CALL migrate_002_drop_legacy_notification_unique();
DROP PROCEDURE migrate_002_drop_legacy_notification_unique();
