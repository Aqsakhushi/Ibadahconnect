const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const Order = require('../models/Order');
const requireSponsor = require('../middleware/requireSponsor');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

const JC = {
  merchantId: process.env.JAZZCASH_MERCHANT_ID || '',
  password: process.env.JAZZCASH_PASSWORD || '',
  salt: process.env.JAZZCASH_INTEGRITY_SALT || '',
  postUrl: 'https://sandbox.jazzcash.com.pk/ApplicationAPI/API/2.0/Purchase/DoMWalletTransaction',
};

const PAYMENTABLE_STATUSES = ['', null, 'Unpaid', 'Awaiting Payment', 'Pending'];
const pad2 = (n) => String(n).padStart(2, '0');
const jcDate = (date) =>
  `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;

function normalizeOrderCodes(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((code) => String(code || '').trim().toUpperCase()).filter(Boolean))];
}

async function findSponsorOrders(userId, codes) {
  if (!codes.length || codes.length > 20) return null;
  const orders = await Order.find({
    $and: [
      { $or: [{ sponsor: userId }, { sponsorId: userId }] },
      { $or: [{ orderCode: { $in: codes } }, { trackingCode: { $in: codes } }] },
    ],
  });
  if (orders.length !== codes.length) return null;
  const foundCodes = new Set(orders.flatMap((order) => [order.orderCode, order.trackingCode]
    .filter(Boolean).map((code) => String(code).toUpperCase())));
  return codes.every((code) => foundCodes.has(code)) ? orders : null;
}

function orderTotal(order) {
  return Number(order.totalPrice || order.total || order.amount || order.price || 0);
}

function getPaymentableOrders(orders) {
  return orders.every((order) => PAYMENTABLE_STATUSES.includes(String(order.paymentStatus || '')));
}

/* ============ JazzCash pay ============ */
router.post('/jazzcash/pay', requireSponsor, async (req, res) => {
  try {
    const orderCodes = normalizeOrderCodes(req.body?.orderCodes);
    if (!orderCodes.length) {
      return res.status(400).json({ success: false, message: 'No orders found to pay.' });
    }
    if (orderCodes.length > 20) {
      return res.status(400).json({ success: false, message: 'A payment can include no more than 20 orders.' });
    }

    const cleanPhone = String(req.body?.phone || '').replace(/[\s-]/g, '');
    if (!/^03\d{9}$/.test(cleanPhone)) {
      return res.status(400).json({ success: false, message: 'Invalid JazzCash mobile number. Format: 03XXXXXXXXX' });
    }

    if (!JC.merchantId || !JC.password || !JC.salt) {
      return res.status(503).json({ success: false, message: 'JazzCash is not configured. No payment was taken.' });
    }
    if (typeof fetch !== 'function') {
      return res.status(500).json({ success: false, message: 'Live JazzCash mode needs Node.js 18+.' });
    }

    const orders = await findSponsorOrders(req.user._id, orderCodes);
    if (!orders) return res.status(404).json({ success: false, message: 'One or more orders were not found for this account.' });
    if (!getPaymentableOrders(orders)) {
      return res.status(409).json({ success: false, message: 'One or more orders are already paid or under review.' });
    }

    const amount = orders.reduce((sum, order) => sum + orderTotal(order), 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'The order total is invalid.' });
    }

    const now = new Date();
    const expiry = new Date(now.getTime() + 60 * 60 * 1000);
    const txnRef = `T${jcDate(now)}${Math.floor(100 + Math.random() * 900)}`;
    const orderIds = orders.map((order) => order._id);
    const locked = await Order.updateMany(
      { _id: { $in: orderIds }, paymentStatus: { $in: PAYMENTABLE_STATUSES } },
      { $set: { paymentStatus: 'Processing', paymentRef: txnRef } }
    );
    if (locked.modifiedCount !== orderIds.length) {
      return res.status(409).json({ success: false, message: 'Payment status changed. Reload your orders and try again.' });
    }

    const restorePaymentState = async () => {
      await Order.updateMany(
        { _id: { $in: orderIds }, paymentStatus: 'Processing', paymentRef: txnRef },
        { $set: { paymentStatus: 'Awaiting Payment', paymentRef: '' } }
      );
    };

    try {
      const params = {
        pp_Version: '2.0',
        pp_TxnType: 'MWALLET',
        pp_Language: 'EN',
        pp_MerchantID: JC.merchantId,
        pp_Password: JC.password,
        pp_TxnRefNo: txnRef,
        pp_Amount: String(Math.round(amount * 100)),
        pp_TxnDateTime: jcDate(now),
        pp_TxnExpiryDateTime: jcDate(expiry),
        pp_BillReference: 'IBADAHCONNECT',
        pp_Description: 'IbadahConnect Order Payment',
        pp_MobileNumber: cleanPhone,
      };
      const hashString = Object.keys(params).sort().map((key) => params[key]).join('&');
      params.pp_SecureHash = crypto.createHmac('sha256', JC.salt).update(hashString).digest('hex').toUpperCase();
      const response = await fetch(JC.postUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const gatewayResponse = await response.json();
      if (!response.ok || String(gatewayResponse.pp_ResponseCode) !== '000') {
        await restorePaymentState();
        return res.status(402).json({
          success: false,
          message: gatewayResponse.pp_ResponseMessage || 'JazzCash could not process this payment without additional information. No payment was taken; use bank transfer or contact support.',
        });
      }

      const paid = await Order.updateMany(
        { _id: { $in: orderIds }, paymentStatus: 'Processing', paymentRef: txnRef },
        { $set: { paymentStatus: 'Paid', paymentMethod: 'JazzCash', paymentRef: txnRef, paidAt: new Date() } }
      );
      if (paid.modifiedCount !== orderIds.length) {
        console.error('[PAYMENT STATUS ERROR] Gateway approved transaction but not all order records were updated:', txnRef);
        return res.status(500).json({ success: false, message: 'Payment was approved but order confirmation needs support review.', txnRef });
      }
      return res.json({ success: true, txnRef, simulated: false });
    } catch (gatewayError) {
      await restorePaymentState();
      throw gatewayError;
    }
  } catch (error) {
    console.error('[JAZZCASH PAYMENT ERROR]', error.message);
    return res.status(500).json({ success: false, message: 'Payment processing failed.' });
  }
});

/* ============ Bank transfer receipt ============ */
router.post('/bank/submit', requireSponsor, async (req, res) => {
  try {
    const orderCodes = normalizeOrderCodes(req.body?.orderCodes);
    if (!orderCodes.length) return res.status(400).json({ success: false, message: 'No orders found.' });
    if (orderCodes.length > 20) return res.status(400).json({ success: false, message: 'A receipt can cover no more than 20 orders.' });
    const senderName = String(req.body?.senderName || '').trim();
    if (!senderName) return res.status(400).json({ success: false, message: 'Sender account title is required.' });

    const match = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(req.body?.receiptImage || ''));
    if (!match) return res.status(400).json({ success: false, message: 'Please upload a valid receipt image (PNG/JPG/WEBP).' });
    if (match[2].length > 11 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'Receipt image must be under 8MB.' });
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'Receipt image must be under 8MB.' });
    }

    const orders = await findSponsorOrders(req.user._id, orderCodes);
    if (!orders) return res.status(404).json({ success: false, message: 'One or more orders were not found for this account.' });
    if (!getPaymentableOrders(orders)) {
      return res.status(409).json({ success: false, message: 'One or more orders are already paid or under review.' });
    }

    const ext = match[1].toLowerCase().replace('jpeg', 'jpg');
    const uploadsDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    const filename = `bank-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, filename), buffer);
    const receiptUrl = `${req.protocol}://${req.get('host')}/uploads/${filename}`;
    const paymentRef = `BT${Date.now()}${Math.floor(100 + Math.random() * 900)}`;

    const updated = await Order.updateMany(
      { _id: { $in: orders.map((order) => order._id) }, paymentStatus: { $in: PAYMENTABLE_STATUSES } },
      { $set: { paymentStatus: 'Under Review', paymentMethod: 'Bank Transfer', paymentRef, receiptUrl, senderName } }
    );
    if (updated.modifiedCount !== orders.length) {
      return res.status(409).json({ success: false, message: 'Payment status changed. Reload your orders and try again.' });
    }
    return res.json({ success: true, txnRef: paymentRef, receiptUrl });
  } catch (error) {
    console.error('[BANK TRANSFER SUBMISSION ERROR]', error.message);
    return res.status(500).json({ success: false, message: 'Bank transfer submission failed.' });
  }
});

/* ============ Admin verify / reject bank payment ============ */
router.put('/verify/:orderCode', requireAdmin, async (req, res) => {
  const action = String(req.body?.action || '');
  if (!['approve', 'reject'].includes(action)) {
    return res.status(400).json({ success: false, message: 'Action must be approve or reject.' });
  }
  try {
    const set = action === 'approve'
      ? { paymentStatus: 'Paid', paidAt: new Date() }
      : { paymentStatus: 'Unpaid', paidAt: null };
    const result = await Order.updateOne(
      {
        $or: [
          { orderCode: String(req.params.orderCode).toUpperCase() },
          { trackingCode: String(req.params.orderCode).toUpperCase() },
        ],
        paymentStatus: 'Under Review',
        paymentMethod: 'Bank Transfer',
        receiptUrl: { $exists: true, $ne: '' },
      },
      { $set: set }
    );
    if (!result.matchedCount) {
      return res.status(404).json({ success: false, message: 'Pending bank transfer receipt not found.' });
    }
    return res.json({ success: true, message: action === 'approve' ? 'Payment verified.' : 'Payment rejected.' });
  } catch (error) {
    console.error('[ADMIN PAYMENT VERIFICATION ERROR]', error.message);
    return res.status(500).json({ success: false, message: 'Could not update payment status.' });
  }
});

module.exports = router;
