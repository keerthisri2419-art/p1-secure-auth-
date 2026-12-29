# Secure User Authentication System
Node.js, Express, MongoDB, HTML/CSS/JS.

## Run
1. Install Node.js 18+ and MongoDB Community Server (or use a MongoDB Atlas URI).
2. `npm install`
3. Copy `.env.example` to `.env` (Windows: `copy .env.example .env`) and edit it.
4. `npm start`, then open http://localhost:3000
5. OTP appears in the terminal unless SMTP_USER / SMTP_PASS are set.
6. Register with ADMIN_EMAIL to get the admin role.

## Security features
- Passwords and OTPs hashed with bcrypt
- JWT in an httpOnly, SameSite=strict cookie (1 hour)
- Sessions stored in MongoDB, so logout really revokes the token
- OTP: 5 minute expiry, 5 attempts, 1 minute resend cooldown
- Role-based authorization (user / admin)
- Helmet headers, rate limiting, input validation
- Password reset logs out all devices

## Test checklist
Register, verify OTP, log in, view dashboard, log out, forgot password, admin role change.
