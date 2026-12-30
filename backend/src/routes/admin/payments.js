const express = require('express');
const { requireAdmin, requireStaff } = require('../../middleware/auth');
const paymentsController = require('../../modules/admin/payments/payments.controller');

const router = express.Router();

router.get('/ledger', requireStaff, paymentsController.getLedger);
router.patch('/:id', requireAdmin, paymentsController.updatePayment);
router.get('/:id/invoice', requireStaff, paymentsController.getInvoice);
router.post('/:id/refund', requireAdmin, paymentsController.refundPayment);
router.post('/:id/void', requireAdmin, paymentsController.voidPayment);

module.exports = router;
