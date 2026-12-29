const { Schema, model } = require('mongoose');

const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  verified: { type: Boolean, default: false }
}, { timestamps: true }));

const Otp = model('Otp', new Schema({
  email: String,
  purpose: { type: String, enum: ['verify', 'reset'] },
  code: String,
  attempts: { type: Number, default: 0 },
  sentAt: Date,
  expiresAt: { type: Date, expires: 0 } // MongoDB auto-deletes
}));

const Session = model('Session', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  device: String,
  ip: String,
  expiresAt: { type: Date, expires: 0 }
}, { timestamps: true }));

module.exports = { User, Otp, Session };
