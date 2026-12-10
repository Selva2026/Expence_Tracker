const User = require('../models/User');
const { buildLoginGreeting } = require('../utils/greeting');

/**
 * GET /api/user/profile
 */
const getProfile = async (req, res) => {
  const clientHour =
    req.query.clientHour !== undefined ? Number(req.query.clientHour) : undefined;
  const greetingMessage = buildLoginGreeting({
    name: req.user.name,
    isNewUser: false,
    clientHour: Number.isInteger(clientHour) ? clientHour : undefined,
  });

  return res.status(200).json({
    success: true,
    user: req.user.toSafeJSON(),
    greetingMessage,
  });
};

/**
 * PUT /api/user/profile
 * Supports JSON fields and multipart image upload (field: profileImage).
 */
const updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    const { name, phone, currency, monthlyBudget, profileImage, removeImage } = req.body;

    if (name !== undefined && String(name).trim()) {
      user.name = String(name).trim();
    }
    if (phone !== undefined) {
      user.phone = String(phone).trim();
    }
    if (currency !== undefined && String(currency).trim()) {
      user.currency = String(currency).trim().toUpperCase();
    }
    if (monthlyBudget !== undefined && monthlyBudget !== '') {
      const budgetNum = Number(monthlyBudget);
      if (Number.isNaN(budgetNum) || budgetNum < 0) {
        return res.status(400).json({
          success: false,
          message: 'Monthly budget must be a non-negative number.',
        });
      }
      user.monthlyBudget = budgetNum;
    }

    if (req.file) {
      user.profileImage = `/uploads/profiles/${req.file.filename}`;
    } else if (removeImage === true || removeImage === 'true') {
      user.profileImage = '';
    } else if (profileImage !== undefined) {
      user.profileImage = String(profileImage).trim();
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile settings updated successfully.',
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/user/change-password
 */
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required.',
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long.',
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
};
