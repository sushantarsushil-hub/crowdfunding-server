const { betterAuth } = require('better-auth');
const mongoose = require('mongoose');
const env = require('./env');

const authConfig = {
  jwt: {
    secret: env.JWT_SECRET,
    expiresIn: env.JWT_EXPIRES_IN,
  },
  google: {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
  },
  betterAuth: {
    secret: env.BETTER_AUTH_SECRET,
    url: env.BETTER_AUTH_URL,
  },
};

const trustedOrigins = [
  env.FRONTEND_URL,
  env.BETTER_AUTH_URL,
  ...(env.NODE_ENV !== 'production'
    ? ['http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173']
    : []),
].filter(Boolean);

/**
 * Primary Better Auth Instance
 */
const authInstance = betterAuth({
  database: mongoose.connection ? mongoose.connection.db : null,
  secret: authConfig.betterAuth.secret,
  baseURL: authConfig.betterAuth.url,
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
  },
  socialProviders: {
    google: {
      clientId: authConfig.google.clientId,
      clientSecret: authConfig.google.clientSecret,
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
});

module.exports = {
  auth: authInstance,
  jwt: authConfig.jwt,
  google: authConfig.google,
  betterAuth: authConfig.betterAuth,
};
