USE geoattend_db;
INSERT INTO workshops(title,description,workshop_date,start_time,end_time,attendance_start_time,attendance_end_time,venue_name,latitude,longitude,attendance_radius,registration_status)
VALUES('AI & Full Stack Development Workshop','Hands-on workshop covering modern AI-assisted full-stack application development.',CURDATE(),'09:00:00','12:00:00',NOW(),DATE_ADD(NOW(),INTERVAL 1 DAY),'College Convocation Hall',13.174139,80.097889,100,'OPEN');
