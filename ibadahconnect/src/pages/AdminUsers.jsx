import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import API from '../api';
import toast from 'react-hot-toast';
import { FaSearch, FaCircle, FaEye, FaUserSlash, FaUserCheck, FaTimes } from 'react-icons/fa';

const AdminUsers = () => {
  const [searchParams] = useSearchParams();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');
  const [selectedUser, setSelectedUser] = useState(null);
  const [busyUserId, setBusyUserId] = useState('');

  const fetchUsers = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await API.get('/auth/all-users');
      setUsers(Array.isArray(res.data) ? res.data : []);
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Could not load users.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const filteredUsers = users.filter((user) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    return [user.firstName, user.lastName, user.email, user.phone, user.country, user.role]
      .some((value) => String(value || '').toLowerCase().includes(query));
  });

  const showDetails = async (id) => {
    try {
      const { data } = await API.get(`/auth/users/${id}`);
      setSelectedUser(data);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not load user details.');
    }
  };

  const setAccountActive = async (user) => {
    const isActive = user.isActive === false;
    setBusyUserId(user._id);
    try {
      const { data } = await API.patch(`/auth/users/${user._id}/status`, { isActive });
      setUsers((current) => current.map((item) => item._id === user._id ? data.user : item));
      toast.success(data.message || `Account ${isActive ? 'activated' : 'deactivated'}.`);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || 'Could not update account status.');
    } finally {
      setBusyUserId('');
    }
  };

  if (loading) return <div className="text-center py-10 text-gray-500">Loading users...</div>;

  return (
    <div>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Manage Users</h1>
          <p className="text-gray-500 text-sm">Review registered accounts, order history and account access.</p>
        </div>
        <div className="relative w-full md:w-72">
          <input
            type="search"
            placeholder="Search name, email or role..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            aria-label="Search users"
            className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white border border-gray-200 focus:outline-none focus:border-primary text-sm shadow-sm"
          />
          <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button onClick={fetchUsers} className="font-bold underline">Retry</button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase border-b border-gray-200">
              <tr>
                <th className="py-4 px-6 font-semibold tracking-wider">User</th>
                <th className="py-4 px-6 font-semibold tracking-wider hidden md:table-cell">Phone</th>
                <th className="py-4 px-6 font-semibold tracking-wider hidden lg:table-cell">Country</th>
                <th className="py-4 px-6 font-semibold tracking-wider">Role</th>
                <th className="py-4 px-6 font-semibold tracking-wider">Account</th>
                <th className="py-4 px-6 font-semibold tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredUsers.length === 0 ? (
                <tr><td colSpan="6" className="text-center py-10 text-gray-500">No users found.</td></tr>
              ) : filteredUsers.map((user) => {
                const active = user.isActive !== false;
                return (
                  <tr key={user._id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                          {user.firstName ? user.firstName[0].toUpperCase() : 'U'}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{user.firstName} {user.lastName}</p>
                          <p className="text-xs text-gray-500">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-gray-600 hidden md:table-cell">{user.phone || 'N/A'}</td>
                    <td className="py-4 px-6 text-gray-600 hidden lg:table-cell">{user.country || 'N/A'}</td>
                    <td className="py-4 px-6">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        user.role === 'Admin' ? 'bg-red-50 text-red-600 border-red-200' :
                          user.role === 'Performer' ? 'bg-purple-50 text-purple-600 border-purple-200' :
                            'bg-blue-50 text-blue-600 border-blue-200'
                      }`}>{user.role || 'Sponsor'}</span>
                    </td>
                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold ${
                        active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
                      }`}>
                        <FaCircle className={`text-[8px] ${active ? 'text-green-500' : 'text-gray-400'}`} />
                        {active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-2">
                        <button onClick={() => showDetails(user._id)} title="View user and orders" aria-label="View user details" className="p-2 rounded-lg text-blue-700 hover:bg-blue-50">
                          <FaEye />
                        </button>
                        <button
                          onClick={() => setAccountActive(user)}
                          disabled={busyUserId === user._id}
                          title={active ? 'Deactivate account' : 'Activate account'}
                          aria-label={active ? 'Deactivate account' : 'Activate account'}
                          className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                        >
                          {active ? <FaUserSlash /> : <FaUserCheck />}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setSelectedUser(null)}>
          <section className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{selectedUser.user.firstName} {selectedUser.user.lastName}</h2>
                <p className="text-sm text-gray-500">{selectedUser.user.email} · {selectedUser.user.role}</p>
              </div>
              <button onClick={() => setSelectedUser(null)} aria-label="Close user details" className="p-2 rounded-lg hover:bg-gray-100"><FaTimes /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-sm mb-6">
              <p><span className="text-gray-500">Phone:</span> {selectedUser.user.phone || 'N/A'}</p>
              <p><span className="text-gray-500">Country:</span> {selectedUser.user.country || 'N/A'}</p>
              <p><span className="text-gray-500">Account:</span> {selectedUser.user.isActive ? 'Active' : 'Deactivated'}</p>
              <p><span className="text-gray-500">Joined:</span> {selectedUser.user.createdAt ? new Date(selectedUser.user.createdAt).toLocaleDateString() : 'N/A'}</p>
            </div>
            <h3 className="font-bold text-gray-900 mb-3">Order history</h3>
            {selectedUser.orders.length === 0 ? (
              <p className="text-sm text-gray-500">No orders found for this account.</p>
            ) : (
              <div className="space-y-2">
                {selectedUser.orders.map((order) => (
                  <div key={order._id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-gray-100 p-3 text-sm">
                    <span className="font-medium">{order.packageTitle || order.packageName || order.serviceType || 'Service'}</span>
                    <span className="text-gray-500">{order.orderCode || order.trackingCode || order._id}</span>
                    <span>{order.status || 'Pending'} · {order.paymentStatus || 'Unpaid'}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminUsers;
