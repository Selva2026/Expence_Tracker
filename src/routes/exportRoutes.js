const express = require('express');
const { exportEntries, downloadExport } = require('../controllers/exportController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/', exportEntries);
router.get('/download', downloadExport);

module.exports = router;
