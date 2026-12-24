'use strict';

const cron = require('node-cron');
const notification = require('../services/notificationService');

module.exports = (runtimeConfig) => {
  if (!runtimeConfig || !runtimeConfig.email) {
    throw new Error('Validated runtime configuration is required for the reminder job.');
  }
  if (!runtimeConfig.email.automaticRemindersEnabled) return null;
  if (runtimeConfig.email.mode === 'disabled') {
    throw new Error('The automatic reminder job cannot run while email sending is disabled.');
  }

  return cron.schedule('*/15 * * * *', async () => {
    try {
      const result = await notification.sendAbsenceReminders();
      console.log('[GeoAttend reminder job]', result);
    } catch (error) {
      console.error('Reminder job failed', error.message);
    }
  });
};
