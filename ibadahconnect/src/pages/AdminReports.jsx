import { useCallback, useEffect, useState } from 'react';
import API from '../api';
import toast from 'react-hot-toast';

const AdminReports = () => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async () => {
    if (from && to && from > to) {
      setError('Start date must be before end date.');
      setLoading(false);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const { data } = await API.get('/admin/reports', { params: { ...(from ? { from } : {}), ...(to ? { to } : {}) } });
      setReport(data);
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Could not load reports.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const stats = report?.stats || {};
  const metrics = [
    ['Orders', stats.totalOrders],
    ['Completed orders', stats.completedOrders],
    ['Paid revenue', `PKR ${(Number(stats.totalRevenue) || 0).toLocaleString()}`],
    ['Paid donations', `PKR ${(Number(stats.totalDonations) || 0).toLocaleString()}`],
    ['New users', stats.totalUsers],
    ['Performers', stats.totalPerformers],
  ];

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Reports</h1>
          <p className="text-gray-500 text-sm">Operational and payment summaries from MongoDB.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-gray-600">From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 block rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-gray-600">To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1 block rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm" /></label>
          <button onClick={() => { setFrom(''); setTo(''); }} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50">Reset</button>
        </div>
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex justify-between gap-4"><span>{error}</span><button onClick={loadReport} className="font-bold underline">Retry</button></div>}
      {loading ? (
        <p className="text-center py-12 text-gray-500">Loading report data...</p>
      ) : report && (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
            {metrics.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-gray-500">{label}</p>
                <p className="mt-2 text-2xl font-extrabold text-gray-900">{value ?? 0}</p>
              </div>
            ))}
          </div>
          <div className="grid xl:grid-cols-2 gap-6">
            <ReportTable title="Orders by month" columns={['Month', 'Orders', 'Completed', 'Paid revenue']} rows={(report.ordersByMonth || []).map((row) => [row._id, row.orders, row.completed, `PKR ${Number(row.paidRevenue || 0).toLocaleString()}`])} />
            <ReportTable title="User registrations by month" columns={['Month', 'Users', 'Performers']} rows={(report.usersByMonth || []).map((row) => [row._id, row.users, row.performers])} />
          </div>
        </>
      )}
    </div>
  );
};

function ReportTable({ title, columns, rows }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm overflow-x-auto">
      <h2 className="font-bold text-gray-900 mb-4">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-gray-500">No records in this range.</p> : (
        <table className="w-full text-sm text-left">
          <thead><tr className="border-b border-gray-100 text-xs uppercase text-gray-500">{columns.map((column) => <th key={column} className="py-2 pr-4">{column}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row[0]} className="border-b border-gray-50 last:border-0">{row.map((cell, index) => <td key={`${row[0]}-${index}`} className="py-3 pr-4 text-gray-700">{cell}</td>)}</tr>)}</tbody>
        </table>
      )}
    </section>
  );
}

export default AdminReports;
