const { Schema, model } = require('mongoose');

module.exports = model('User', new Schema({
  name: { type: String, required: true, maxlength: 50 },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  verified: { type: Boolean, default: false },
  otp: { hash: String, purpose: String, expires: Number, attempts: Number },
  sessions: { type: [String], default: [] }
}, { timestamps: true }));
