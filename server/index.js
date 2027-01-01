// server/index.js
import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import User from './models/User.js';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import quoteRouter from './routes/quote.js';
import contactRouter from './routes/contact.js';
// Routers
import trackRouter from './routes/track.js';
import authRouter from './routes/auth.js';
import usersRouter from './routes/users.js';
import { requireAuth, requireRole } from './middleware/auth.js';

const app = express();
app.set('trust proxy', 1);

// ---------- Basic middlewares ----------
app.use(helmet({ contentSecurityPolicy: false }));

// CORS configuration (supports comma-separated CLIENT_URL + same-origin)
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const corsOptions = {
    origin(origin, cb) {
      if (process.env.NODE_ENV !== 'production') return cb(null, true);
      if (!origin) return cb(null, true);
      const host = req.headers.host;
      if (host && (origin === `https://${host}` || origin === `http://${host}`)) {
        return cb(null, true);
      }
      if (allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
    optionsSuccessStatus: 200,
  };
  cors(corsOptions)(req, res, next);
});

// Rate Limiting
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 requests per windowMs
  message: 'Too many login attempts from this IP, please try again after 15 minutes',
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan('dev'));

// ---------- Mongoose cached connection (serverless-safe) ----------
mongoose.set('bufferCommands', false);
mongoose.set('strictQuery', true);

const mongooseOpts = {
  dbName: process.env.MONGO_DB_NAME || undefined,
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 20000,
  retryWrites: true,
  w: 'majority',
  heartbeatFrequencyMS: 8000,
};

let dbPromise = null;
let adminBootstrapped = false;

export async function ensureDbConnected() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const MONGODB_URI = process.env.MONGODB_URI;
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is missing');
  }

  if (!dbPromise) {
    console.log('⏳ Connecting to MongoDB…');
    dbPromise = mongoose
      .connect(MONGODB_URI, mongooseOpts)
      .then(async (conn) => {
        console.log('✅ MongoDB connected');

        // Bootstrap only once per cold start (safe & idempotent)
        if (!adminBootstrapped && process.env.BOOTSTRAP_ADMIN_EMAIL && process.env.BOOTSTRAP_ADMIN_PASS) {
          adminBootstrapped = true;
          const email = process.env.BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
          const exists = await User.findOne({ email }).lean();
          if (!exists) {
            await User.create({
              email,
              passwordHash: await bcrypt.hash(process.env.BOOTSTRAP_ADMIN_PASS, 10),
              role: 'it',
              active: true,
              forcePasswordChange: true,
            });
            console.log('🛠 Bootstrapped default IT user (must change password on first login).');
          }
        }

        return conn;
      })
      .catch((err) => {
        dbPromise = null;
        throw err;
      });
  }

  return dbPromise;
}

// ---------- Health check (before DB middleware) ----------
app.get('/healthz', (_req, res) => res.status(200).send('ok'));

// Contact form route (does not require MongoDB)
app.use('/api/contact', apiLimiter, contactRouter);

// ---------- Ensure DB connection for remaining API routes ----------
app.use('/api', async (_req, res, next) => {
  try {
    await ensureDbConnected();
    next();
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err?.message || err);
    res.status(503).json({ ok: false, message: 'Database unavailable' });
  }
});

// ---------- API routes ----------
app.use('/api/quote', apiLimiter, quoteRouter);
app.use('/api/track', apiLimiter, trackRouter.public);
app.use('/api/track-secure', apiLimiter, requireAuth, trackRouter.secure);
app.use('/api/users', apiLimiter, requireAuth, requireRole('it'), usersRouter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth', apiLimiter, authRouter);

// Unmatched API routes -> JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, message: 'Not Found' });
});

// ---------- Static & SPA fallback (local / Render only; Vercel serves Public/ from CDN) ----------
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, '..', 'Public');

if (!process.env.VERCEL) {
  app.use(express.static(PUBLIC_DIR));

  // ---------- Catch-all (must be LAST) ----------
  app.get('*', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
}

// ---------- Global Error Handler ----------
app.use((err, _req, res, _next) => {
  console.error('Unhandled Error:', err);
  res.status(500).json({ ok: false, message: 'Internal Server Error' });
});

// ---------- Start standalone server (local / Render only) ----------
const PORT = process.env.PORT || 5050;
const HOST = '0.0.0.0';

if (!process.env.VERCEL) {
  ensureDbConnected()
    .then(() => {
      app.listen(PORT, HOST, () => {
        console.log(`🚀 Server listening on http://${HOST}:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('❌ MongoDB connection failed:', err?.message || err);
      process.exit(1);
    });

  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log('⏬ Shutting down…');
    await mongoose.connection.close();
    process.exit(0);
  });
}

export default app;
