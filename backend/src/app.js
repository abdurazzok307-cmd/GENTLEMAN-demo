const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.set('trust proxy', 1); // correct client IPs behind ngrok / cloudflared / a reverse proxy
app.disable('x-powered-by');

app.use(
  helmet({
    // Product images are loaded by the frontend from another origin in development.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Telegram Web (web.telegram.org) shows Mini Apps inside an iframe, so framing is
    // restricted with CSP frame-ancestors instead of the all-or-nothing X-Frame-Options.
    frameguard: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://telegram.org'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https://nominatim.openstreetmap.org'],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'", 'https://web.telegram.org', 'https://*.telegram.org'],
      },
    },
  })
);

const allowedOrigins = new Set(env.clientUrls);
if (/^https?:\/\//.test(env.webAppUrl)) allowedOrigins.add(new URL(env.webAppUrl).origin);
app.use(
  cors({
    origin(origin, callback) {
      // Same-origin requests and tools such as curl send no Origin header.
      callback(null, !origin || allowedOrigins.has(origin));
    },
  })
);

app.use(express.json({ limit: '200kb' }));

/*
 * Local-only: the tunnel helper (npm run tunnel) reports a new public address here, so the
 * bot's buttons follow a changing quick-tunnel URL without restarting the server.
 */
app.post('/api/internal/web-app-url', async (req, res) => {
  const { isLocalRequest } = require('./utils/helpers');
  if (env.isProduction || !isLocalRequest(req)) return res.status(403).json({ message: 'Local requests only' });
  const url = typeof req.body.url === 'string' ? req.body.url.trim().replace(/\/$/, '') : '';
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) return res.status(400).json({ message: 'An https:// origin is required' });
  env.webAppUrl = url;
  allowedOrigins.add(new URL(url).origin);
  const { refreshWebApp } = require('./bot/bot');
  const bot = await refreshWebApp().catch(() => '');
  return res.json({ ok: true, url, bot });
});

app.use('/uploads', express.static(env.uploadsDir, { maxAge: '1d', index: false }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.API_RATE_LIMIT) || 3000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many requests. Please slow down.' },
});
app.use('/api', apiLimiter, routes);
app.use('/api', notFound);
app.use('/uploads', notFound);

// Single-port mode: when the frontend has been built (npm run build), serve it from here.
const distDir = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.get('*', (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
