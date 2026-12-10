const express = require('express');
const {
  createEntry,
  getEntries,
  getFilterMetadata,
  getEntryById,
  updateEntry,
  deleteEntry,
} = require('../controllers/entryController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/meta', getFilterMetadata);
router.route('/').get(getEntries).post(createEntry);
router.route('/:id').get(getEntryById).put(updateEntry).delete(deleteEntry);

module.exports = router;
