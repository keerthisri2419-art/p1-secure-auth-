require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const { User, Otp, Session } = require('./models');

const { PORT = 3000, MONGO_URI, JWT_SECRET, ADMIN_EMAIL = '', SMTP_USER, SMTP_PASS, NODE_ENV } = process.env;
if (!MONGO_URI || !JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('Set MONGO_URI and JWT_SECRET (32+ characters) in the .env file');
  process.exit(1);
}
const HOUR = 60 * 60 * 1000;
const mailer = SMTP_USER && nodemailer.createTransport({ service: 'gmail', auth: { user: SMTP_USER, pass: SMTP_PASS } });

const app = express();
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, message: { message: 'Too many attempts. Try after 15 minutes.' } }));

const fail = (status, message) => Object.assign(new Error(message), { status });
const text = v => (typeof v === 'string' ? v.trim() : '');
const getEmail = v => {
  const e = text(v).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw fail(400, 'Enter a valid email');
  return e;
};
const checkPassword = p => {
  if (typeof p !== 'string' || p.length < 8 || p.length > 64 || !/[A-Za-z]/.test(p) || !/\d/.test(p))
    throw fail(400, 'Password needs 8-64 characters with letters and numbers');
  return p;
};

async function sendOtp(email, purpose) {
  const old = await Otp.findOne({ email, purpose });
  if (old && Date.now() - old.sentAt < 60000) return; // 1 minute cooldown
  const otp = String(crypto.randomInt(100000, 1000000));
  if (mailer) await mailer.sendMail({ from: SMTP_USER, to: email, subject: 'Your OTP code', text: `Your OTP is ${otp}. Valid for 5 minutes.` });
  else console.log(`OTP for ${email} (${purpose}): ${otp}`);
  await Otp.findOneAndUpdate({ email, purpose },
    { code: await bcrypt.hash(otp, 10), attempts: 0, sentAt: new Date(), expiresAt: new Date(Date.now() + 5 * 60000) },
    { upsert: true });
}

async function useOtp(email, purpose, otp) {
  const rec = await Otp.findOneAndUpdate({ email, purpose, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } });
  if (!rec || !(await bcrypt.compare(text(otp), rec.code))) throw fail(400, 'Wrong or expired OTP');
  await rec.deleteOne();
}

app.post('/api/auth/register', async (req, res) => {
  const b = req.body || {};
  const name = text(b.name), email = getEmail(b.email), password = checkPassword(b.password);
  if (name.length < 2 || name.length > 50) throw fail(400, 'Name must be 2-50 characters');
  if (await User.exists({ email, verified: true })) throw fail(409, 'Email already registered');
  await User.findOneAndUpdate({ email }, { name, password: await bcrypt.hash(password, 12) }, { upsert: true, setDefaultsOnInsert: true });
  await sendOtp(email, 'verify');
  res.status(201).json({ message: 'OTP sent. Check your email (or server terminal).' });
});

app.post('/api/auth/verify', async (req, res) => {
  const email = getEmail(req.body?.email);
  await useOtp(email, 'verify', req.body.otp);
  const role = email === ADMIN_EMAIL.toLowerCase() ? 'admin' : 'user';
  await User.updateOne({ email }, { verified: true, role });
  res.json({ message: 'Email verified. You can log in now.' });
});

app.post('/api/auth/resend', async (req, res) => {
  const email = getEmail(req.body?.email);
  const purpose = req.body.purpose === 'reset' ? 'reset' : 'verify';
  if (await User.exists({ email, verified: purpose === 'reset' })) await sendOtp(email, purpose);
  res.json({ message: 'If allowed, an OTP was sent. Wait 1 minute between requests.' });
});

app.post('/api/auth/login', async (req, res) => {
  const email = getEmail(req.body?.email);
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password))) throw fail(401, 'Wrong email or password');
  if (!user.verified) {
    await sendOtp(email, 'verify');
    return res.status(403).json({ message: 'Verify your email with the OTP first', needsOtp: true });
  }
  const session = await Session.create({ user: user._id, device: req.get('user-agent'), ip: req.ip, expiresAt: new Date(Date.now() + HOUR) });
  const token = jwt.sign({ sid: session.id }, JWT_SECRET, { expiresIn: '1h' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'strict', secure: NODE_ENV === 'production', maxAge: HOUR });
  res.json({ message: 'Logged in' });
});

app.post('/api/auth/forgot', async (req, res) => {
  const email = getEmail(req.body?.email);
  if (await User.exists({ email, verified: true })) await sendOtp(email, 'reset');
  res.json({ message: 'If the email is registered, an OTP was sent.' });
});

app.post('/api/auth/reset', async (req, res) => {
  const email = getEmail(req.body?.email), password = checkPassword(req.body.password);
  await useOtp(email, 'reset', req.body.otp);
  const user = await User.findOneAndUpdate({ email }, { password: await bcrypt.hash(password, 12) });
  if (user) await Session.deleteMany({ user: user._id });
  res.json({ message: 'Password changed. Log in again.' });
});

// JWT must be valid AND its session must still exist in the database
async function auth(req, res, next) {
  let sid;
  try { sid = jwt.verify(req.cookies.token, JWT_SECRET).sid; } catch { throw fail(401, 'Please log in'); }
  const session = await Session.findById(sid).populate('user');
  if (!session?.user || session.expiresAt < new Date()) throw fail(401, 'Session ended. Log in again.');
  req.session = session;
  req.user = session.user;
  next();
}
const allow = role => (req, res, next) => {
  if (req.user.role !== role) throw fail(403, 'Access denied');
  next();
};

app.get('/api/me', auth, async (req, res) => {
  const { name, email, role } = req.user;
  const list = await Session.find({ user: req.user._id }).sort('-createdAt');
  const sessions = list.map(s => ({ id: s.id, device: s.device, ip: s.ip, created: s.createdAt, current: s.id === req.session.id }));
  res.json({ name, email, role, sessions });
});

app.post('/api/logout', auth, async (req, res) => {
  await req.session.deleteOne();
  res.clearCookie('token').json({ message: 'Logged out' });
});

app.post('/api/logout-all', auth, async (req, res) => {
  await Session.deleteMany({ user: req.user._id });
  res.clearCookie('token').json({ message: 'Logged out everywhere' });
});

app.get('/api/admin/users', auth, allow('admin'), async (req, res) => {
  res.json(await User.find({}, 'name email role verified'));
});

app.patch('/api/admin/users/:id', auth, allow('admin'), async (req, res) => {
  const { id } = req.params, role = req.body?.role;
  if (!mongoose.isValidObjectId(id) || !['user', 'admin'].includes(role)) throw fail(400, 'Invalid request');
  if (id === req.user.id) throw fail(400, 'You cannot change your own role');
  await User.updateOne({ _id: id }, { role });
  res.json({ message: 'Role updated' });
});

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 ? 'Server error. Check the terminal.' : err.message });
});

mongoose.connect(MONGO_URI)
  .then(() => app.listen(PORT, () => console.log(`Open http://localhost:${PORT}`)))
  .catch(e => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
