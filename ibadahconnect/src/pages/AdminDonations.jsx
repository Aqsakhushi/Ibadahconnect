import { useCallback, useEffect, useState } from 'react';
import API from '../api';
import toast from 'react-hot-toast';

const STATUSES = ['All', 'Paid', 'Under Review', 'Unpaid', 'Awaiting Payment'];

const AdminDonations = () => {
  const [donations, setDonations] = useState([]);
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDonations = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const params = {};
      if (status !== 'All') params.paymentStatus = status;
      if (search.trim()) params.search = search.trim();
      const { data } = await API.get('/admin/donations', { params });
      setDonations(Array.isArray(data) ? data : []);
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Could not load donation records.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    const timer = setTimeout(loadDonations, 250);
    return () => clearTimeout(timer);
  }, [loadDonations]);

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Donations &amp; Sadaqah</h1>
          <p className="text-gray-500 text-sm">Donation and non-Badal service orders recorded in the platform.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search service, sponsor or order..."
            aria-label="Search donations"
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm"
          />
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter payment status" className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
            {STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex justify-between gap-4"><span>{error}</span><button onClick={loadDonations} className="font-bold underline">Retry</button></div>}

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <p className="text-center py-12 text-gray-500">Loading donation records...</p>
        ) : donations.length === 0 ? (
          <p className="text-center py-12 text-gray-500">No donation records match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-4">Service</th>
                  <th className="px-5 py-4">Sponsor</th>
                  <th className="px-5 py-4">Order</th>
                  <th className="px-5 py-4">Amount</th>
                  <th className="px-5 py-4">Payment</th>
                  <th className="px-5 py-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {donations.map((order) => {
                  const sponsor = order.sponsor && typeof order.sponsor === 'object'
                    ? `${order.sponsor.firstName || ''} ${order.sponsor.lastName || ''}`.trim()
                    : order.sponsorName;
                  const amount = Number(order.totalPrice || order.total || order.price || order.amount || 0);
                  return (
                    <tr key={order._id} className="hover:bg-gray-50">
                      <td className="px-5 py-4 font-semibold text-gray-900">{order.packageTitle || order.packageName || order.serviceType || order.packageId?.title || 'Donation service'}</td>
                      <td className="px-5 py-4 text-gray-600">{sponsor || order.sponsorEmail || 'Sponsor'}</td>
                      <td className="px-5 py-4 font-mono text-xs text-gray-500">{order.orderCode || order.trackingCode || order._id}</td>
                      <td className="px-5 py-4 font-semibold">PKR {amount.toLocaleString()}</td>
                      <td className="px-5 py-4">{order.paymentStatus || 'Unpaid'}</td>
                      <td className="px-5 py-4 text-gray-500">{order.createdAt ? new Date(order.createdAt).toLocaleDateString() : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDonations;
