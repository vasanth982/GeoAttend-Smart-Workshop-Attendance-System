const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const { validateJwtSecret } = require('./config/authConfig');
const { validateRuntimeConfig } = require('./config/runtimeConfig');

let runtimeConfig;
try {
  validateJwtSecret();
  runtimeConfig = validateRuntimeConfig();
} catch (error) {
  console.error(`Server configuration error: ${error.message}`);
  process.exit(1);
}

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
const app = express();

if (isProduction) {
  app.set('trust proxy', 1);
}

const normalizeOrigin = (value) => String(value || '').trim().replace(/\/+$/, '');
const allowedOrigins = (
  process.env.CORS_ORIGIN !== undefined
    ? process.env.CORS_ORIGIN
    : (isProduction ? '' : 'http://localhost:5173,http://127.0.0.1:5173')
)
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

if (process.env.RENDER_EXTERNAL_URL) {
  const renderOrigin = normalizeOrigin(process.env.RENDER_EXTERNAL_URL);
  if (renderOrigin && !allowedOrigins.includes(renderOrigin)) {
    allowedOrigins.push(renderOrigin);
  }
}

app.use(cors((req, callback) => {
  const rawOrigin = req.header('Origin');
  if (!rawOrigin) {
    return callback(null, { origin: false });
  }

  const origin = normalizeOrigin(rawOrigin);
  const host = req.get('host');
  const sameOrigin = host ? `${req.protocol}://${host}` : '';

  if (allowedOrigins.includes(origin) || (sameOrigin && origin === sameOrigin)) {
    return callback(null, {
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      optionsSuccessStatus: 204,
    });
  }

  const corsError = new Error(`CORS origin denied: ${rawOrigin}`);
  corsError.status = 403;
  return callback(corsError);
}));

app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/students', require('./routes/studentRoutes'));
app.use('/api/workshops', require('./routes/workshopRoutes'));
app.use('/api/attendance', require('./routes/attendanceRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/admin/emails', require('./routes/emailRoutes'));
app.get('/api/health', (req, res) => res.json({ status: 'ok', app: 'GeoAttend' }));

app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API route not found.' });
});

const frontendDistPath = path.resolve(__dirname, '..', 'frontend', 'dist');
const frontendIndexPath = path.join(frontendDistPath, 'index.html');

if (fs.existsSync(frontendIndexPath)) {
  app.use(express.static(frontendDistPath));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/assets/')) {
      return res.status(404).json({ message: 'Asset not found.' });
    }
    res.sendFile(frontendIndexPath);
  });
} else if (isProduction) {
  console.warn(
    `Frontend build not found at ${frontendIndexPath}. Run "npm run build --prefix frontend" before starting in production.`
  );
}

app.use(require('./middleware/errorMiddleware'));
require('./jobs/attendanceReminderJob')(runtimeConfig);

const port = Number(process.env.PORT || 5000);
const host = process.env.HOST || (isProduction ? '0.0.0.0' : '127.0.0.1');
app.listen(port, host, () => console.log(`GeoAttend server running on http://${host}:${port}`));
