const express = require('express');
const {
  getProfile,
  updateProfile,
  sendChangePasswordOtp,
  changePassword,
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const { uploadProfileImage } = require('../middleware/upload');

const router = express.Router();

router.use(protect);

router.get('/profile', getProfile);
router.put('/profile', uploadProfileImage.single('profileImage'), updateProfile);
router.post('/send-change-password-otp', sendChangePasswordOtp);
router.put('/change-password', changePassword);

module.exports = router;
