import { useCallback, useEffect, useState } from 'react';
import API from '../api';
import toast from 'react-hot-toast';
import { FaHistory } from 'react-icons/fa';

const AdminHistory = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHistory = useCallback(async () => {
    setError('');
    try {
      const { data } = await API.get('/admin/activity');
      setHistory(Array.isArray(data) ? data : []);
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Could not load recent activity.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Activity History</h1>
        <p className="text-gray-500 text-sm">Recent registrations, bookings and service record changes from the database.</p>
      </div>
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex justify-between gap-4">
          <span>{error}</span><button onClick={loadHistory} className="font-bold underline">Retry</button>
        </div>
      )}
      <div className="bg-white p-6 md:p-8 rounded-xl border border-gray-200 shadow-sm">
        {loading ? (
          <p className="text-center py-8 text-gray-500">Loading activity...</p>
        ) : history.length === 0 ? (
          <div className="text-center py-10">
            <FaHistory className="text-4xl text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">No recent activity found.</p>
          </div>
        ) : (
          <ul className="space-y-6">
            {history.map((item) => (
              <li key={item.id} className="flex items-start gap-4 pb-6 border-b border-gray-100 last:border-0 last:pb-0">
                <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center text-green-700 font-bold text-sm shrink-0">
                  {item.kind?.charAt(0) || 'A'}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-gray-900">{item.kind || 'Activity'}</p>
                  <p className="text-sm text-gray-500 break-words">{item.detail || '—'}{item.status ? ` · ${item.status}` : ''}</p>
                  <p className="text-xs text-gray-400 mt-1">{item.date ? new Date(item.date).toLocaleString() : 'Date unavailable'}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default AdminHistory;
