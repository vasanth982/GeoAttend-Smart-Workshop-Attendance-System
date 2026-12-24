'use strict';

const haversine = require('./haversine');
const geofence = require('./geofence');

const KOLKATA_OFFSET_MS = 330 * 60 * 1000;

function parseKolkataDateTime(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const utc = Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate(),
      value.getUTCHours(),
      value.getUTCMinutes(),
      value.getUTCSeconds()
    );
    return utc - KOLKATA_OFFSET_MS;
  }

  const match = String(value ?? '').trim().match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (!match) return null;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText = '00'] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (year < 1970 || month < 1 || month > 12 || day < 1 || day > 31
    || hour > 23 || minute > 59 || second > 59) return null;

  const utc = new Date(0);
  utc.setUTCFullYear(year, month - 1, day);
  utc.setUTCHours(hour, minute, second, 0);
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1
    || utc.getUTCDate() !== day) return null;
  return utc.getTime() - KOLKATA_OFFSET_MS;
}

function attendanceWindowStatus(workshop, now = Date.now()) {
  const start = parseKolkataDateTime(workshop.attendance_start_time);
  const end = parseKolkataDateTime(workshop.attendance_end_time);
  if (start === null || end === null || end <= start) {
    return { state: 'closed', start, end };
  }
  if (now < start) return { state: 'before', start, end };
  if (now > end) return { state: 'closed', start, end };
  return { state: 'open', start, end };
}

function kolkataParts(timestamp = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(timestamp)).reduce((result, part) => {
    if (part.type !== 'literal') result[part.type] = part.value;
    return result;
  }, {});
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
}

function numericValue(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function validateLocation(latitudeValue, longitudeValue, accuracyValue, accuracyLimit = 100) {
  const latitude = numericValue(latitudeValue);
  const longitude = numericValue(longitudeValue);
  const accuracy = numericValue(accuracyValue);
  const limit = Math.min(Number(accuracyLimit), geofence.radiusMeters);

  if (latitude === null || longitude === null || latitude < -90 || latitude > 90
    || longitude < -180 || longitude > 180) {
    return { error: { status: 400, message: 'Valid GPS coordinates are required.' } };
  }
  if (accuracy === null || accuracy < 0 || !Number.isFinite(limit) || limit <= 0) {
    return { error: { status: 400, message: 'A valid GPS accuracy reading is required.' } };
  }
  if (accuracy > limit) {
    return {
      error: {
        status: 400,
        message: `GPS accuracy is too low (${Math.round(accuracy)}m). Move outdoors and try again.`,
      },
    };
  }

  const distance = haversine(latitude, longitude, geofence.latitude, geofence.longitude);
  if (distance + accuracy > geofence.radiusMeters) {
    return {
      error: {
        status: 403,
        message: 'Your GPS reading does not confirm that you are within the 100-metre attendance area.',
        distance: Math.round(distance),
        radius: geofence.radiusMeters,
      },
    };
  }
  return { latitude, longitude, accuracy, distance, radius: geofence.radiusMeters };
}

module.exports = {
  attendanceWindowStatus,
  kolkataParts,
  parseKolkataDateTime,
  validateLocation,
};
