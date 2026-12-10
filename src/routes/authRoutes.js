const express = require('express');
const {
  register,
  login,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  logout,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-otp', verifyResetOtp);
router.post('/reset-password', resetPassword);
router.post('/logout', protect, logout);

module.exports = router;
