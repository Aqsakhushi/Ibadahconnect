const express = require('express');
const Order = require('../models/Order');
const Package = require('../models/Package');
const User = require('../models/User');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();
const BADAL_PATTERN = '(umrah|hajj)';

function parseDate(value, label) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    const error = new Error(`Invalid ${label} date.`);
    error.status = 400;
    throw error;
  }
  if (label === 'end' && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    date.setHours(23, 59, 59, 999);
  }
  return date;
}

function buildDateRange(query) {
  const start = parseDate(query.from, 'start');
  const end = parseDate(query.to, 'end');
  if (start && end && start > end) {
    const error = new Error('Start date must be before end date.');
    error.status = 400;
    throw error;
  }
  if (!start && !end) return {};
  return { createdAt: { ...(start ? { $gte: start } : {}), ...(end ? { $lte: end } : {}) } };
}

const orderSummaryPipeline = (match) => [
  { $match: match },
  {
    $project: {
      amount: {
        $cond: [
          { $gt: [{ $ifNull: ['$totalPrice', 0] }, 0] },
          '$totalPrice',
          {
            $cond: [
              { $gt: [{ $ifNull: ['$total', 0] }, 0] },
              '$total',
              {
                $cond: [
                  { $gt: [{ $ifNull: ['$amount', 0] }, 0] },
                  '$amount',
                  { $ifNull: ['$price', 0] },
                ],
              },
            ],
          },
        ],
      },
      status: { $toLower: { $ifNull: ['$status', 'pending'] } },
      paymentStatus: { $toLower: { $ifNull: ['$paymentStatus', 'unpaid'] } },
      paymentRef: { $ifNull: ['$paymentRef', ''] },
      serviceText: {
        $concat: [
          { $ifNull: ['$serviceType', ''] },
          ' ',
          { $ifNull: ['$packageTitle', ''] },
          ' ',
          { $ifNull: ['$packageName', ''] },
        ],
      },
    },
  },
  {
    $group: {
      _id: null,
      totalOrders: { $sum: 1 },
      pendingOrders: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
      activeOrders: {
        $sum: { $cond: [{ $in: ['$status', ['assigned', 'in progress']] }, 1, 0] },
      },
      completedOrders: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      cancelledOrders: {
        $sum: { $cond: [{ $in: ['$status', ['cancelled', 'canceled']] }, 1, 0] },
      },
      totalPayments: { $sum: { $cond: [{ $ne: ['$paymentRef', ''] }, 1, 0] } },
      paidPayments: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] } },
      pendingPayments: {
        $sum: { $cond: [{ $in: ['$paymentStatus', ['unpaid', 'under review', 'pending', 'awaiting payment', 'processing']] }, 1, 0] },
      },
      revenue: {
        $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] },
      },
      totalDonations: {
        $sum: {
          $cond: [
            {
              $and: [
                { $eq: ['$paymentStatus', 'paid'] },
                { $not: [{ $regexMatch: { input: '$serviceText', regex: BADAL_PATTERN, options: 'i' } }] },
              ],
            },
            '$amount',
            0,
          ],
        },
      },
    },
  },
];

async function getOverviewStats(dateRange = {}) {
  const [
    totalUsers,
    totalPerformers,
    pendingPerformers,
    approvedPerformers,
    ordersResult,
  ] = await Promise.all([
    User.countDocuments(dateRange),
    User.countDocuments({ ...dateRange, role: 'Performer' }),
    User.countDocuments({
      ...dateRange,
      role: 'Performer',
      isActive: { $ne: false },
      isVerified: { $ne: true },
      performerStatus: { $nin: ['Approved', 'Rejected', 'Suspended'] },
    }),
    User.countDocuments({
      ...dateRange,
      role: 'Performer',
      $or: [{ performerStatus: 'Approved' }, { isVerified: true }],
    }),
    Order.aggregate(orderSummaryPipeline(dateRange)),
  ]);
  const orderStats = ordersResult[0] || {};
  return {
    totalUsers,
    totalPerformers,
    pendingPerformerApprovals: pendingPerformers,
    approvedPerformers,
    totalOrders: orderStats.totalOrders || 0,
    pendingOrders: orderStats.pendingOrders || 0,
    activeOrders: orderStats.activeOrders || 0,
    completedOrders: orderStats.completedOrders || 0,
    cancelledOrders: orderStats.cancelledOrders || 0,
    totalPayments: orderStats.totalPayments || 0,
    paidPayments: orderStats.paidPayments || 0,
    pendingPayments: orderStats.pendingPayments || 0,
    totalRevenue: orderStats.revenue || 0,
    totalDonations: orderStats.totalDonations || 0,
  };
}

router.get('/overview', requireAdmin, async (req, res) => {
  try {
    const dateRange = buildDateRange(req.query);
    const [stats, recentOrders] = await Promise.all([
      getOverviewStats(dateRange),
      Order.find(dateRange)
        .populate('sponsor', 'firstName lastName email')
        .populate('performer', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);
    return res.json({ stats, recentOrders, generatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('[ADMIN OVERVIEW ERROR]', error.message);
    return res.status(error.status || 500).json({ message: error.status ? error.message : 'Could not load admin overview.' });
  }
});

router.get('/reports', requireAdmin, async (req, res) => {
  try {
    const dateRange = buildDateRange(req.query);
    const [stats, ordersByMonth, usersByMonth] = await Promise.all([
      getOverviewStats(dateRange),
      Order.aggregate([
        { $match: dateRange },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            orders: { $sum: 1 },
            paidRevenue: {
              $sum: {
                $cond: [
                  { $eq: [{ $toLower: { $ifNull: ['$paymentStatus', ''] } }, 'paid'] },
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$totalPrice', 0] }, 0] },
                      '$totalPrice',
                      {
                        $cond: [
                          { $gt: [{ $ifNull: ['$total', 0] }, 0] },
                          '$total',
                          {
                            $cond: [
                              { $gt: [{ $ifNull: ['$amount', 0] }, 0] },
                              '$amount',
                              { $ifNull: ['$price', 0] },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  0,
                ],
              },
            },
            completed: {
              $sum: { $cond: [{ $eq: [{ $toLower: '$status' }, 'completed'] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate([
        { $match: dateRange },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            users: { $sum: 1 },
            performers: { $sum: { $cond: [{ $eq: ['$role', 'Performer'] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);
    return res.json({ stats, ordersByMonth, usersByMonth });
  } catch (error) {
    console.error('[ADMIN REPORTS ERROR]', error.message);
    return res.status(error.status || 500).json({ message: error.status ? error.message : 'Could not load reports.' });
  }
});

router.get('/donations', requireAdmin, async (req, res) => {
  try {
    const query = {};
    if (req.query.paymentStatus && req.query.paymentStatus !== 'All') {
      query.paymentStatus = req.query.paymentStatus;
    }
    const search = String(req.query.search || '').trim();
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(escaped, 'i');
      query.$or = [
        { packageTitle: pattern },
        { packageName: pattern },
        { serviceType: pattern },
        { orderCode: pattern },
        { trackingCode: pattern },
        { sponsorName: pattern },
        { sponsorEmail: pattern },
      ];
    }
    const orders = await Order.find(query)
      .populate('packageId', 'title category')
      .populate('sponsor', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .lean();
    const donations = orders.filter((order) => {
      const category = String(order.packageId?.category || '').trim();
      const service = `${order.serviceType || ''} ${order.packageTitle || ''} ${order.packageName || ''}`;
      if (category) return !/^(umrah|hajj)(\s+badal)?$/i.test(category);
      return !new RegExp(BADAL_PATTERN, 'i').test(service);
    });
    return res.json(donations);
  } catch (error) {
    console.error('[ADMIN DONATIONS ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load donation records.' });
  }
});

router.get('/payments', requireAdmin, async (req, res) => {
  try {
    const query = {};
    if (req.query.status && req.query.status !== 'All') query.paymentStatus = req.query.status;
    const orders = await Order.find(query)
      .populate('sponsor', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .lean();
    return res.json(orders.filter((order) =>
      order.paymentStatus || order.paymentMethod || order.paymentRef || order.receiptUrl
    ));
  } catch (error) {
    console.error('[ADMIN PAYMENTS ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load payment records.' });
  }
});

router.get('/activity', requireAdmin, async (req, res) => {
  try {
    const [users, orders, packages] = await Promise.all([
      User.find().select('firstName lastName role createdAt').sort({ createdAt: -1 }).limit(8).lean(),
      Order.find().select('packageTitle packageName serviceType status createdAt').sort({ createdAt: -1 }).limit(8).lean(),
      Package.find().select('title category createdAt updatedAt').sort({ updatedAt: -1 }).limit(8).lean(),
    ]);
    const activity = [
      ...users.map((user) => ({
        id: `user-${user._id}`,
        kind: 'User registration',
        detail: `${`${user.firstName || ''} ${user.lastName || ''}`.trim() || 'User'} (${user.role || 'account'})`,
        date: user.createdAt,
      })),
      ...orders.map((order) => ({
        id: `order-${order._id}`,
        kind: 'Booking created',
        detail: order.packageTitle || order.packageName || order.serviceType || 'Service order',
        status: order.status || 'Pending',
        date: order.createdAt,
      })),
      ...packages.map((service) => ({
        id: `package-${service._id}`,
        kind: 'Service record updated',
        detail: service.title || service.category || 'Service',
        date: service.updatedAt || service.createdAt,
      })),
    ].filter((item) => item.date)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 20);
    return res.json(activity);
  } catch (error) {
    console.error('[ADMIN ACTIVITY ERROR]', error.message);
    return res.status(500).json({ message: 'Could not load recent activity.' });
  }
});

module.exports = router;
