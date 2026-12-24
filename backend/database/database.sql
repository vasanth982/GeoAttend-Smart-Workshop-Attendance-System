CREATE DATABASE IF NOT EXISTS geoattend_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE geoattend_db;

CREATE TABLE IF NOT EXISTS users (
 id INT AUTO_INCREMENT PRIMARY KEY,
 full_name VARCHAR(100) NOT NULL,
 student_id VARCHAR(50) NULL,
 email VARCHAR(100) NOT NULL UNIQUE,
 phone VARCHAR(15) NULL,
 department VARCHAR(100) NULL,
 year_of_study VARCHAR(20) NULL,
 password VARCHAR(255) NOT NULL,
 role ENUM('STUDENT','ADMIN') NOT NULL DEFAULT 'STUDENT',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_users_student_id (student_id),
 INDEX idx_users_department (department)
);

CREATE TABLE IF NOT EXISTS workshops (
 id INT AUTO_INCREMENT PRIMARY KEY,
 title VARCHAR(200) NOT NULL,
 description TEXT,
 workshop_date DATE NOT NULL,
 start_time TIME NOT NULL,
 end_time TIME NOT NULL,
 attendance_start_time DATETIME NULL,
 attendance_end_time DATETIME NULL,
 venue_name VARCHAR(200) DEFAULT 'College Convocation Hall',
 latitude DECIMAL(10,7) DEFAULT 13.174139,
 longitude DECIMAL(10,7) DEFAULT 80.097889,
 attendance_radius INT NOT NULL DEFAULT 100,
 registration_status ENUM('OPEN','CLOSED') DEFAULT 'OPEN',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT chk_workshops_attendance_radius CHECK (attendance_radius BETWEEN 1 AND 100),
 CONSTRAINT chk_workshops_latitude CHECK (latitude BETWEEN -90 AND 90),
 CONSTRAINT chk_workshops_longitude CHECK (longitude BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS workshop_registrations (
 id INT AUTO_INCREMENT PRIMARY KEY,
 student_id INT NOT NULL,
 workshop_id INT NOT NULL,
 registration_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 registration_status ENUM('REGISTERED','REMOVED') NOT NULL DEFAULT 'REGISTERED',
 UNIQUE KEY uq_registration (student_id, workshop_id),
 FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE RESTRICT,
 FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE RESTRICT,
 INDEX idx_workshop_reg (workshop_id)
);

CREATE TABLE IF NOT EXISTS attendance (
 id INT AUTO_INCREMENT PRIMARY KEY,
 student_id INT NOT NULL,
 workshop_id INT NOT NULL,
 latitude DECIMAL(10,7) NOT NULL,
 longitude DECIMAL(10,7) NOT NULL,
 distance_from_venue DECIMAL(10,2) NOT NULL,
 location_accuracy DECIMAL(10,2) NOT NULL,
 attendance_date DATE NOT NULL,
 attendance_time TIME NOT NULL,
 status ENUM('PRESENT','ABSENT') NOT NULL DEFAULT 'PRESENT',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_attendance (student_id, workshop_id),
 FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE RESTRICT,
 FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS email_notifications (
 id INT AUTO_INCREMENT PRIMARY KEY,
 student_id INT NOT NULL,
 workshop_id INT NOT NULL,
 recipient_email VARCHAR(190) NOT NULL,
 subject VARCHAR(255) NOT NULL,
 email_status ENUM('PENDING','SENT','FAILED') DEFAULT 'PENDING',
 notification_type VARCHAR(40) NOT NULL DEFAULT 'ATTENDANCE_REMINDER',
 sent_at DATETIME NULL,
 error_message TEXT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_notification_student_workshop_type (student_id, workshop_id, notification_type),
 FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE RESTRICT,
 FOREIGN KEY (workshop_id) REFERENCES workshops(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS audit_logs (
 id INT AUTO_INCREMENT PRIMARY KEY,
 admin_id INT NULL,
 action VARCHAR(100) NOT NULL,
 entity_type VARCHAR(100) NOT NULL,
 entity_id INT NULL,
 description TEXT,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL
);
