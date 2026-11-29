import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate, Outlet } from 'react-router-dom';
import { FaTachometerAlt, FaUsers, FaBox, FaCalendarCheck, FaUserCheck, FaHistory, FaSignOutAlt, FaMoneyBillWave, FaScroll, FaHourglassHalf, FaCheckCircle, FaTimesCircle, FaReceipt, FaSearch, FaBell } from 'react-icons/fa';
import BrandLogo from '../components/BrandLogo';
import API from '../api';
import { getCurrentUser, logout } from '../utils/auth';

/* ------------------------------------------------------------------
   SPONSOR RESOLVER (fixes the "Unknown" names in Recent Bookings)
   Order documents store the sponsor under different field names
   depending on the checkout flow (sponsor / sponsorId / user /
   userId / createdBy / customer / owner). The value can be a
   populated object OR a raw string id. This helper turns it into
   { name, email } — raw ids are looked up in the users list.
------------------------------------------------------------------ */
const SPONSOR_KEYS = ['sponsor', 'sponsorId', 'user', 'userId', 'createdBy', 'customer', 'owner'];

function sponsorInfoOf(ord, usersById) {
  let base = null;
  for (const k of SPONSOR_KEYS) {
    const v = ord ? ord[k] : null;
    if (!v) continue;
    if (typeof v === 'object') {
      base = { firstName: v.firstName, lastName: v.lastName, email: v.email };
    } else {
      const u = usersById[String(v)];
      if (u) base = { firstName: u.firstName, lastName: u.lastName, email: u.email };
    }
    if (base && (base.firstName || base.lastName || base.email)) break;
  }
  if (!base && ord) {
    // last resort: order document me khud email/name fields ho
    const email = ord.email || ord.sponsorEmail || ord.customerEmail || '';
    const name = ord.customerName || ord.name || '';
    if (email || name) base = { firstName: name, lastName: '', email };
  }
  const name = base ? [base.firstName, base.lastName].filter(Boolean).join(' ').trim() : '';
  return { name: name || 'Unknown', email: (base && base.email) || '' };
}

// Animated Counter (NaN-safe: works even if `end` is undefined/null)
const Counter = ({ end, duration = 1500 }) => {
  const [count, setCount] = useState(0);
  const target = Number(end) || 0;

  useEffect(() => {
    const startTime = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      setCount(Math.floor(progress * target));
      if (progress >= 1) clearInterval(timer);
    }, 16);
    return () => clearInterval(timer);
  }, [target, duration]);

  return <span>{count.toLocaleString()}</span>;
};

// Overview Component (Dashboard Stats & Recent Bookings)
export const AdminOverview = () => {
  const [stats, setStats] = useState({});
  const [recentOrders, setRecentOrders] = useState([]);
  const [failedList, setFailedList] = useState([]);
  const usersById = {};

  useEffect(() => {
    let alive = true;

    const fetchStats = async () => {
      try {
        const { data } = await API.get('/admin/overview');
        if (!alive) return;
        setStats(data.stats || {});
        setRecentOrders(Array.isArray(data.recentOrders) ? data.recentOrders : []);
        setFailedList([]);
      } catch (error) {
        if (!alive) return;
        const status = error.response?.status;
        setFailedList([status ? `Overview: HTTP ${status}` : 'Overview: backend connection failed']);
        console.error('[AdminDashboard] overview failed:', error.message);
      }
    };

    fetchStats();
    const timer = setInterval(fetchStats, 15000);
    const onFocus = () => fetchStats();
    window.addEventListener('focus', onFocus);

    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const adminUser = getCurrentUser() || {};
  const adminName = [adminUser.firstName, adminUser.lastName].filter(Boolean).join(' ') || adminUser.name || 'Admin';
  const metricCards = [
    { label: 'Total Users', value: stats.totalUsers, icon: FaUsers, href: '/admin/users', color: 'bg-blue-50 text-blue-600' },
    { label: 'Total Performers', value: stats.totalPerformers, icon: FaUserCheck, href: '/admin/performers', color: 'bg-purple-50 text-purple-600' },
    { label: 'Pending Approvals', value: stats.pendingPerformerApprovals, icon: FaHourglassHalf, href: '/admin/performers', color: 'bg-amber-50 text-amber-600' },
    { label: 'Approved Performers', value: stats.approvedPerformers, icon: FaCheckCircle, href: '/admin/performers', color: 'bg-green-50 text-green-600' },
    { label: 'Total Orders', value: stats.totalOrders, icon: FaCalendarCheck, href: '/admin/bookings', color: 'bg-blue-50 text-blue-600' },
    { label: 'Pending Orders', value: stats.pendingOrders, icon: FaHourglassHalf, href: '/admin/bookings', color: 'bg-amber-50 text-amber-600' },
    { label: 'Active Orders', value: stats.activeOrders, icon: FaCalendarCheck, href: '/admin/bookings', color: 'bg-purple-50 text-purple-600' },
    { label: 'Completed Orders', value: stats.completedOrders, icon: FaCheckCircle, href: '/admin/bookings', color: 'bg-green-50 text-green-600' },
    { label: 'Cancelled Orders', value: stats.cancelledOrders, icon: FaTimesCircle, href: '/admin/bookings', color: 'bg-red-50 text-red-600' },
    { label: 'Payment Transactions', value: stats.totalPayments, icon: FaReceipt, href: '/admin/payments', color: 'bg-blue-50 text-blue-600' },
    { label: 'Paid Revenue', value: `PKR ${(Number(stats.totalRevenue) || 0).toLocaleString()}`, icon: FaMoneyBillWave, href: '/admin/payments', color: 'bg-green-50 text-green-600', currency: true },
    { label: 'Pending Payments', value: stats.pendingPayments, icon: FaHourglassHalf, href: '/admin/payments', color: 'bg-amber-50 text-amber-600' },
    { label: 'Paid Donations', value: `PKR ${(Number(stats.totalDonations) || 0).toLocaleString()}`, icon: FaBox, href: '/admin/donations', color: 'bg-purple-50 text-purple-600', currency: true },
  ];

  return (
    <div>
      {/* PARTIAL-FAILURE BANNER — shows exactly which endpoint failed and why */}
      {failedList.length > 0 && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <p className="font-bold mb-1">Admin overview data could not load</p>
          <ul className="list-disc ml-5 space-y-0.5 mb-2">
            {failedList.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-red-500">The dashboard will retry automatically every 15 seconds.</p>
        </div>
      )}

      {/* Premium Large Welcome Banner */}
      <div className="relative rounded-2xl overflow-hidden mb-8 shadow-lg h-48 md:h-56">
        <img
          src="https://images.unsplash.com/photo-1591604129939-f1efa4d9f7fa?q=80&w=1600&auto=format&fit=crop"
          alt="Makkah"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0a1a14]/95 via-[#0a1a14]/80 to-[#1B5E20]/40"></div>
        <div className="relative p-8 md:p-10 h-full flex flex-col justify-center z-10">
          <h1 className="text-3xl md:text-4xl font-extrabold text-white mb-2" style={{ fontFamily: 'Amiri, serif' }}>Dashboard Overview</h1>
          <p className="text-gray-300 text-base">Welcome back, {adminName}. Here is the latest verified activity.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-10">
        {metricCards.map(({ label, value, icon: Icon, href, color, currency }) => (
          <Link key={label} to={href} className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl ${color} flex items-center justify-center text-xl shrink-0`}>
              <Icon />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
              <h3 className="text-xl font-extrabold text-gray-900 truncate">
                {currency ? value : <Counter end={value} />}
              </h3>
            </div>
          </Link>
        ))}
      </div>

      {/* Recent Bookings Table with Avatars */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-bold text-gray-900">Recent Bookings</h3>
          <div className="flex items-center gap-3">
            {failedList.length === 0 && (
              <span className="text-xs text-gray-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
                Live — auto refreshes every 15s
              </span>
            )}
            <Link to="/admin/bookings" className="text-primary text-sm font-semibold hover:underline">View All</Link>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase border-b border-gray-200">
              <tr>
                <th className="py-3 px-4">Sponsor</th>
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center py-6 text-gray-500">
                    {failedList.length ? 'Recent bookings could not be loaded.' : 'No bookings yet.'}
                  </td>
                </tr>
              ) : (
                recentOrders.map((ord, index) => {
                  const info = sponsorInfoOf(ord, usersById);
                  return (
                  <tr key={ord._id || ord.orderCode || `${ord.serviceType || 'order'}-${index}`} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-gray-200 flex items-center justify-center text-gray-700 font-bold text-sm">
                          {info.name !== 'Unknown' ? info.name[0].toUpperCase() : 'U'}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{info.name}</p>
                          <p className="text-xs text-gray-400 font-normal">{info.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-gray-600 font-medium">{ord.packageTitle || ord.packageName || ord.serviceType || 'Service'}</td>
                    <td className="py-3 px-4 text-gray-900 font-bold">PKR {(Number(ord.totalPrice || ord.price) || 0).toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        ord.status === 'Completed' ? 'bg-green-50 text-green-600 border-green-200' :
                        ord.status === 'In Progress' ? 'bg-blue-50 text-blue-600 border-blue-200' :
                        'bg-yellow-50 text-yellow-600 border-yellow-200'
                      }`}>
                        {ord.status || 'Pending'}
                      </span>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// Main Layout Component
const AdminDashboard = () => {
  const navigate = useNavigate();
  const [adminSearch, setAdminSearch] = useState('');
  const adminUser = getCurrentUser() || {};
  const adminName = [adminUser.firstName, adminUser.lastName].filter(Boolean).join(' ') || adminUser.name || 'Admin';

  const handleLogout = () => {
    logout();
    navigate('/');
  };
  const submitAdminSearch = (event) => {
    event.preventDefault();
    const query = adminSearch.trim();
    if (query) navigate(`/admin/users?search=${encodeURIComponent(query)}`);
  };

  return (
    <div className="min-h-screen bg-gray-100 font-outfit flex">

      {/* Sidebar (Background Changed to Deep Green) */}
      <aside className="hidden md:flex flex-col w-64 bg-[#1B5E20] p-5 h-screen sticky top-0 z-10 flex-shrink-0">
        {/* Top Left Logo */}
        <div className="px-2 py-4 mb-6 border-b border-white/10">
          <BrandLogo variant="light" size="md" />
          <p className="text-[10px] text-gray-300 mt-2 uppercase tracking-widest">Admin Panel</p>
        </div>

        <AdminNavigation />

        {/* Admin Profile Box at Bottom */}
        <div className="mt-auto pt-4 border-t border-white/10">
          <div className="flex items-center gap-3 px-2 py-2 mb-3">
            <div className="w-10 h-10 rounded-full bg-accent flex items-center justify-center text-white font-bold text-sm">{adminName[0].toUpperCase()}</div>
            <div>
              <p className="text-sm font-bold text-white">{adminName}</p>
              <p className="text-xs text-gray-300">{adminUser.email || 'Admin account'}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-red-300 hover:bg-red-500/20 hover:text-white font-semibold text-sm transition-colors">
            <FaSignOutAlt className="text-base w-5" /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto">
        {/* Header with Search Bar and Notification Icon */}
        <header className="bg-white border-b border-gray-200 px-4 md:px-8 py-4 flex justify-between items-center sticky top-0 z-20">
          <form onSubmit={submitAdminSearch} className="relative w-64 hidden md:block">
            <input
              type="search"
              value={adminSearch}
              onChange={(event) => setAdminSearch(event.target.value)}
              placeholder="Search users..."
              aria-label="Search users"
              className="w-full pl-10 pr-4 py-2 rounded-lg bg-gray-50 border border-gray-200 focus:outline-none focus:border-primary text-sm"
            />
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          </form>
          <h2 className="text-lg font-bold text-gray-800 md:hidden">Admin Portal</h2>
          <div className="flex items-center gap-6">
            <Link to="/admin/history" aria-label="View recent admin activity" className="relative text-gray-500 hover:text-primary">
              <FaBell className="text-lg" />
            </Link>
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-gray-700 hidden md:block">{adminName}</span>
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white font-bold text-sm">{adminName[0].toUpperCase()}</div>
            </div>
          </div>
        </header>

        <div className="md:hidden border-b bg-white px-3 py-2 overflow-x-auto">
          <AdminNavigation horizontal />
        </div>
        <div className="p-4 md:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

function AdminNavigation({ horizontal = false }) {
  const items = [
    { to: '/admin', end: true, icon: FaTachometerAlt, label: 'Dashboard' },
    { to: '/admin/users', icon: FaUsers, label: 'Users' },
    { to: '/admin/performers', icon: FaUserCheck, label: 'Performers' },
    { to: '/admin/bookings', icon: FaCalendarCheck, label: 'Bookings' },
    { to: '/admin/packages', icon: FaBox, label: 'Services' },
    { to: '/admin/donations', icon: FaBox, label: 'Donations' },
    { to: '/admin/payments', icon: FaMoneyBillWave, label: 'Payments' },
    { to: '/admin/reports', icon: FaHistory, label: 'Reports' },
    { to: '/admin/history', icon: FaHistory, label: 'Activity' },
    { to: '/admin/rules', icon: FaScroll, label: 'Rules' },
  ];
  return (
    <nav className={horizontal ? 'flex min-w-max gap-2' : 'flex-1 space-y-1 overflow-y-auto'}>
      {items.map(({ to, end, icon: Icon, label }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `${horizontal
            ? 'flex items-center gap-2 px-3 py-2 rounded-full whitespace-nowrap text-xs font-semibold'
            : 'flex items-center gap-3 px-4 py-3 rounded-lg transition-all font-semibold text-sm'} ${
            isActive
              ? horizontal ? 'bg-green-800 text-white' : 'bg-white/20 text-white'
              : horizontal ? 'text-gray-600 hover:bg-gray-100' : 'text-gray-100 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Icon className={horizontal ? 'shrink-0' : 'text-lg w-5'} /> {label}
        </NavLink>
      ))}
    </nav>
  );
}

export default AdminDashboard;