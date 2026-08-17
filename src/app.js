const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');

const routes = require('./routes');
const notFoundHandler = require('./middleware/notFoundMiddleware');
const globalErrorHandler = require('./middlewares/errorMiddleware');

const app = express();

// 1) Security HTTP Headers via Helmet
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production',
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// 2) Explicit CORS Origin Configuration (No Wildcards when credentials are true)
const allowedOrigins = [
  process.env.FRONTEND_URL,
  process.env.CLIENT_URL,
  process.env.BETTER_AUTH_URL,
  ...(process.env.NODE_ENV !== 'production'
    ? ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173']
    : []),
].filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser client tools (curl, postman) or server-to-server calls
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || (process.env.NODE_ENV === 'development' && origin.includes('localhost'))) {
      return callback(null, origin); // Reflect exact matched origin, NEVER '*'
    }
    return callback(new Error(`CORS policy violation: Origin ${origin} is not permitted.`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'stripe-signature'],
  exposedHeaders: ['Set-Cookie'],
  maxAge: 86400, // 24 hours preflight cache
};
app.use(cors(corsOptions));

// 3) General API Rate Limiter (Protection against DDoS and automated scraping)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP address. Please try again in 15 minutes.',
    errors: [{ field: 'rate_limit', message: 'Request limit exceeded.' }],
  },
});
app.use('/api', apiLimiter);

// 4) Stricter Auth Rate Limiter (Protection against brute-force login/register attacks)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
    errors: [{ field: 'auth_rate_limit', message: 'Authentication attempt limit exceeded.' }],
  },
});
app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/register', authLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// 5) Request Body Parsers & Cookie Parser
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
app.use(cookieParser());

// 6) Data Sanitization against NoSQL Query Injection ($ and . operator stripping)
app.use((req, res, next) => {
  if (req.body) mongoSanitize.sanitize(req.body);
  if (req.params) mongoSanitize.sanitize(req.params);
  if (req.query) mongoSanitize.sanitize(req.query);
  next();
});

// 7) API Routes
app.use('/api', routes);
app.use('/api/v1', routes);

// 8) 404 Undefined Route Handler
app.use(notFoundHandler);

// 9) Centralized Global Error Handler Middleware
app.use(globalErrorHandler);

module.exports = app;
