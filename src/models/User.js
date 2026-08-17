const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'User name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'User email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    photoUrl: {
      type: String,
      default: '',
      trim: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    role: {
      type: String,
      enum: {
        values: ['supporter', 'creator', 'admin'],
        message: '{VALUE} is not a valid user role',
      },
      default: 'supporter',
      required: true,
      index: true,
    },
    credits: {
      type: Number,
      default: 0,
      min: [0, 'Credits cannot be negative'],
    },
    raisedCredits: {
      type: Number,
      default: 0,
      min: [0, 'Raised credits cannot be negative'],
    },
    authenticationProvider: {
      type: String,
      enum: ['email', 'google'],
      default: 'email',
      required: true,
    },
    hasReceivedBonus: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual aliases for snake_case field access
userSchema.virtual('profile_image').get(function () {
  return this.photoUrl;
}).set(function (val) {
  this.photoUrl = val;
});

userSchema.virtual('raised_credits').get(function () {
  return this.raisedCredits;
}).set(function (val) {
  this.raisedCredits = val;
});

// Indexes
userSchema.index({ role: 1, email: 1 });

/**
 * Hash password before saving if modified
 */
userSchema.pre('save', async function () {
  if (!this.isModified('passwordHash') || !this.passwordHash) {
    return;
  }
  const salt = await bcrypt.genSalt(12);
  this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
});

/**
 * Helper method to compare entered password with hashed password in database
 */
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.passwordHash) return false;
  return await bcrypt.compare(candidatePassword, this.passwordHash);
};

const User = mongoose.model('User', userSchema);

module.exports = User;
