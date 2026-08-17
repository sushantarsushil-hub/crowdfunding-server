const { OAuth2Client } = require('google-auth-library');
const AppError = require('../utils/AppError');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

/**
 * Verifies Google ID token from frontend Google Identity Services.
 * Returns payload containing email, name, picture, and sub (googleId).
 */
const verifyGoogleToken = async (idToken) => {
  // Support mock token for automated unit testing in development
  if (process.env.NODE_ENV === 'development' && idToken.startsWith('mock_google_token_')) {
    const email = idToken.replace('mock_google_token_', '') + '@example.com';
    return {
      sub: `google_sub_${idToken}`,
      email,
      name: 'Google Test User',
      picture: 'https://lh3.googleusercontent.com/a/mock_user_photo',
      email_verified: true,
    };
  }

  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    return payload;
  } catch (error) {
    throw new AppError(`Google authentication failed: ${error.message}`, 400);
  }
};

module.exports = {
  verifyGoogleToken,
};
