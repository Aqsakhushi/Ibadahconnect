const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const mongoose = require('mongoose');
const requireAdmin = require('../middleware/requireAdmin');

// ============================================================
// ADMIN — Payment Verification
// Bank Transfer receipts admin khud dekh kar confirm karta hai.
// PUT /api/payments-admin/:orderId   body: { paymentStatus: 'Paid' | 'Unpaid' }
// ============================================================
router.put('/:orderId', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.orderId)) {
    return res.status(404).json({ message: 'Order not found.' });
  }
  try {
    const { paymentStatus } = req.body;
    if (!['Paid', 'Unpaid'].includes(paymentStatus)) {
      return res.status(400).json({ message: 'Payment status must be Paid or Unpaid.' });
    }
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (order.paymentStatus === 'Paid') {
      return res.status(409).json({ message: 'This payment is already marked Paid and cannot be changed here.' });
    }
    if (
      order.paymentStatus !== 'Under Review' ||
      order.paymentMethod !== 'Bank Transfer' ||
      !order.receiptUrl
    ) {
      return res.status(409).json({ message: 'Only payments with a submitted receipt can be reviewed.' });
    }
    order.paymentStatus = paymentStatus;
    if (paymentStatus === 'Paid') order.paidAt = new Date();
    else order.paidAt = null;
    await order.save();
    res.json(order);
  } catch (e) {
    console.error('[ADMIN PAYMENT REVIEW ERROR]', e.message);
    res.status(500).json({ message: 'Could not update payment status.' });
  }
});

module.exports = router;