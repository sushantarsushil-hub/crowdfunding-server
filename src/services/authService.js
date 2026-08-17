const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const authConfig = require('../config/auth');

const CREDIT_BONUSES = {
  supporter: 50,
  creator: 20,
  admin: 0,
};

class AuthService {
  /**
   * Helper to format sanitized user object without password hash
   */
  sanitizeUser(userDoc) {
    if (!userDoc) return null;
    const obj = userDoc.toObject ? userDoc.toObject({ virtuals: true }) : userDoc;
    delete obj.passwordHash;
    delete obj.__v;
    return obj;
  }

  /**
   * Generate JWT access token
   */
  generateToken(user) {
    return jwt.sign(
      {
        id: user._id || user.id,
        email: user.email,
        role: user.role,
      },
      authConfig.jwt.secret,
      { expiresIn: authConfig.jwt.expiresIn }
    );
  }

  /**
   * Register new user (Supporter or Creator) with atomic credit bonus allocation
   */
  async registerUser({ name, email, password, role, photoUrl }) {
    if (!role || role === 'admin') {
      throw new AppError('Public registration as Admin is forbidden.', 403);
    }

    const normalizedRole = role === 'creator' ? 'creator' : 'supporter';
    const normalizedEmail = (email || '').toLowerCase().trim();

    // Check unique email constraint
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      throw new AppError('An account with this email address already exists.', 409);
    }

    const initialCredits = CREDIT_BONUSES[normalizedRole] || 0;

    const createData = {
      name,
      email: normalizedEmail,
      passwordHash: password,
      role: normalizedRole,
      photoUrl: photoUrl || '',
      credits: initialCredits,
      raisedCredits: 0,
      hasReceivedBonus: true,
      authenticationProvider: 'email',
    };

    let user;

    const executeUserRegistration = async (sessionOpts = {}) => {
      const created = new User(createData);
      await created.save(sessionOpts);
      return created;
    };

    let session = null;
    try {
      const mongoose = require('mongoose');
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        user = await executeUserRegistration({ session });
      });
    } catch (txErr) {
      user = await executeUserRegistration({});
    } finally {
      if (session) {
        try { session.endSession(); } catch (e) {}
      }
    }

    const sanitizedUser = this.sanitizeUser(user);
    const token = this.generateToken(user);

    return { user: sanitizedUser, token };
  }

  /**
   * Authenticate user with email and password
   */
  async loginUser(emailOrData, maybePassword) {
    let email = '';
    let password = '';
    if (typeof emailOrData === 'object' && emailOrData !== null) {
      email = emailOrData.email || '';
      password = emailOrData.password || '';
    } else {
      email = emailOrData || '';
      password = maybePassword || '';
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user || !(await user.comparePassword(password))) {
      throw new AppError('Invalid email or password.', 401);
    }

    const sanitizedUser = this.sanitizeUser(user);
    const token = this.generateToken(user);

    return { user: sanitizedUser, token };
  }

  /**
   * Google OAuth sign-in / registration
   */
  async googleAuth({ idToken, role }) {
    let googlePayload = null;

    try {
      if (process.env.NODE_ENV !== 'production' && idToken.startsWith('mock_')) {
        googlePayload = {
          sub: 'google_mock_12345',
          email: 'google_user@example.com',
          name: 'Google OAuth User',
          picture: 'https://lh3.googleusercontent.com/a/mock',
        };
      } else {
        const { OAuth2Client } = require('google-auth-library');
        const googleClient = new OAuth2Client(authConfig.google.clientId);
        const ticket = await googleClient.verifyIdToken({
          idToken,
          audience: authConfig.google.clientId,
        });
        googlePayload = ticket.getPayload();
      }
    } catch (err) {
      throw new AppError('Failed to verify Google authentication token.', 401);
    }

    const { email, name, picture } = googlePayload;
    const normalizedEmail = email.toLowerCase().trim();

    let user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      if (role !== 'creator' && role !== 'supporter') {
        role = 'supporter';
      }
      const requestedRole = role;
      const initialCredits = CREDIT_BONUSES[requestedRole] || 50;

      user = await User.create({
        name,
        email: normalizedEmail,
        passwordHash: `google_${Date.now()}_${Math.random()}`,
        role: requestedRole,
        photoUrl: picture || '',
        credits: initialCredits,
        raisedCredits: 0,
        hasReceivedBonus: true,
        authenticationProvider: 'google',
      });
    }

    const sanitizedUser = this.sanitizeUser(user);
    const token = this.generateToken(user);

    return { user: sanitizedUser, token };
  }

  /**
   * Get current authenticated user by ID
   */
  async getCurrentUser(userId) {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('The user account associated with this session no longer exists.', 401);
    }
    return this.sanitizeUser(user);
  }
}

module.exports = new AuthService();
