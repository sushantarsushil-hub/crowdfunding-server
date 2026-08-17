/**
 * Lightweight structured logging utility for production API logging.
 * Formats log messages with ISO timestamp, level, and sanitized metadata.
 */

const sanitizeMeta = (meta) => {
  if (!meta || typeof meta !== 'object') return meta;
  const copy = Array.isArray(meta) ? [...meta] : { ...meta };
  const sensitiveKeys = ['password', 'passwordHash', 'token', 'jwt', 'secret', 'authorization', 'cookie', 'stripeSecretKey', 'mongodb_uri', 'uri'];
  
  for (const key of Object.keys(copy)) {
    if (sensitiveKeys.some((sk) => key.toLowerCase().includes(sk))) {
      copy[key] = '***REDACTED***';
    } else if (typeof copy[key] === 'object' && copy[key] !== null) {
      copy[key] = sanitizeMeta(copy[key]);
    }
  }
  return copy;
};

const formatMessage = (level, message, meta) => {
  const timestamp = new Date().toISOString();
  const logObj = {
    timestamp,
    level,
    message,
    ...(meta && Object.keys(meta).length > 0 && { meta: sanitizeMeta(meta) }),
  };
  return JSON.stringify(logObj);
};

const logger = {
  info: (message, meta = {}) => {
    console.log(formatMessage('INFO', message, meta));
  },
  warn: (message, meta = {}) => {
    console.warn(formatMessage('WARN', message, meta));
  },
  error: (message, meta = {}) => {
    console.error(formatMessage('ERROR', message, meta));
  },
};

module.exports = logger;
