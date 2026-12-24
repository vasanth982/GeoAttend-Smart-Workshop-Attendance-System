'use strict';

const router = require('express').Router();
const controller = require('../controllers/attendanceController');
const authenticate = require('../middleware/authMiddleware');
const requireAdmin = require('../middleware/adminMiddleware');
const requireStudent = require('../middleware/studentMiddleware');

router.post('/verify-location', authenticate, requireStudent, controller.verifyLocation);
router.post('/mark', authenticate, requireStudent, controller.mark);
router.get('/schedule/:id', authenticate, requireStudent, controller.schedule);
router.get('/student', authenticate, requireStudent, controller.student);
router.get('/admin', authenticate, requireAdmin, controller.admin);
router.put('/:id/correct', authenticate, requireAdmin, controller.correct);

module.exports = router;
