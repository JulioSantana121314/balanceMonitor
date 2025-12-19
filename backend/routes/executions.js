const express = require('express');
const router = express.Router();
const executionController = require('../controllers/executionController');

router.get('/', executionController.getAllExecutions);
router.get('/:id', executionController.getExecutionDetail);
router.post('/', executionController.createExecution);
router.patch('/:id/records/:recordId/review', executionController.reviewRecord);
router.get('/:id/records/:recordId/history', executionController.getRecordHistory); // NUEVO
router.get('/:id/export', executionController.exportExecution);

module.exports = router;