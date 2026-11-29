import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../api';
import { getCurrentUser } from '../utils/auth';

const BookingModal = ({ isOpen, onClose, preselectedServiceId }) => {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState(preselectedServiceId || '');
  const [loading, setLoading] = useState(false);
  const [loadingServices, setLoadingServices] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  
  const navigate = useNavigate();
  const user = getCurrentUser();

  useEffect(() => {
    if (preselectedServiceId) {
      setSelectedServiceId(String(preselectedServiceId));
    }
  }, [preselectedServiceId]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoadingServices(true);
    API.get('/packages/all')
      .then(({ data }) => {
        const available = Array.isArray(data) ? data : [];
        if (!active) return;
        setServices(available);
        const preferredId = preselectedServiceId ? String(preselectedServiceId) : '';
        const selected = available.find((service) => String(service._id || service.id) === preferredId);
        setSelectedServiceId(String(selected?._id || selected?.id || available[0]?._id || available[0]?.id || ''));
      })
      .catch((error) => {
        if (active) {
          setMessage(error.response?.data?.message || 'Could not load the service catalog.');
          setMessageType('error');
        }
      })
      .finally(() => {
        if (active) setLoadingServices(false);
      });
    return () => { active = false; };
  }, [isOpen, preselectedServiceId]);

  if (!isOpen) return null;

  const selectedService = services.find((service) =>
    String(service._id || service.id) === String(selectedServiceId)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || !selectedService) {
      setMessage('Select an available service before booking.');
      setMessageType('error');
      return;
    }
    if (name.trim().length < 2 || name.trim().length > 100) {
      setMessage('Recipient name must be between 2 and 100 characters.');
      setMessageType('error');
      return;
    }
    if (relation.trim().length < 2 || relation.trim().length > 100) {
      setMessage('Your relation must be between 2 and 100 characters.');
      setMessageType('error');
      return;
    }
    setLoading(true);
    setMessage('');
    setMessageType('');

    if (!user?.id || String(user.role || '').toLowerCase() !== 'sponsor') {
      setMessage('Please sign in with a Sponsor account to book a service.');
      setMessageType('error');
      setLoading(false);
      return;
    }

    try {
      await API.post('/orders/create', {
        packageId: selectedService._id || selectedService.id,
        recipientName: name.trim(),
        recipientRelation: relation.trim(),
      });

      setMessage('Success! Order booked successfully.');
      setMessageType('success');
      setTimeout(() => {
        onClose();
        if (user.role === 'Admin') {
          navigate('/admin');
        } else {
          navigate('/dashboard');
        }
      }, 1500);

    } catch (err) {
      setMessage(err.response?.data?.message || "Error booking order.");
      setMessageType('error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center backdrop-blur-sm p-4 py-10">
      <div className="bg-white border border-gray-100 rounded-3xl p-8 w-full max-w-md relative shadow-2xl max-h-[90vh] overflow-y-auto">
        
        <button type="button" onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-primary text-2xl">&times;</button>

        <div className="text-center mb-6">
          <h2 className="text-3xl font-extrabold text-primary mb-1" style={{ fontFamily: 'Amiri, serif' }}>Book Service</h2>
          <p className="text-gray-500 text-sm">Fill in the details for the deceased/recipient</p>
        </div>

        {message && (
          <div className={`p-3 rounded-xl mb-4 text-sm text-center font-semibold ${messageType === 'error' ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-green-50 text-green-600 border border-green-200'}`}>
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Select Package / Service</label>
            <select 
              value={selectedServiceId} 
              onChange={(e) => setSelectedServiceId(e.target.value)}
              required
              className="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:border-primary focus:bg-white focus:outline-none transition-colors"
            >
            {services.map(svc => (
              <option key={svc._id || svc.id} value={svc._id || svc.id} className="bg-white">
                {svc.title || svc.name} - PKR {Number(svc.price || 0).toLocaleString()}
                </option>
              ))}
            </select>
            {loadingServices && <p className="mt-1 text-xs text-gray-500">Loading services…</p>}
            {!loadingServices && !services.length && <p className="mt-1 text-xs text-red-700">No services are available right now.</p>}
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Name of Deceased / Recipient</label>
            <input 
              type="text" 
              placeholder="e.g., Ahmad Ali" 
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              maxLength={100}
              className="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:border-primary focus:bg-white focus:outline-none transition-colors" 
              required 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Your Relation</label>
            <input 
              type="text" 
              placeholder="e.g., Son, Brother" 
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              minLength={2}
              maxLength={100}
              className="w-full px-4 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-800 focus:border-primary focus:bg-white focus:outline-none transition-colors" 
              required 
            />
          </div>

          <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold text-gray-500">Total Amount:</span>
              <span className="text-2xl font-extrabold text-primary">PKR {Number(selectedService?.price || 0).toLocaleString()}</span>
            </div>
          </div>

          <button 
            type="submit" 
            disabled={loading || loadingServices || !selectedService}
            className="w-full bg-accent text-white font-bold py-3.5 rounded-xl hover:bg-accent/90 transition-all duration-300 text-lg shadow-md mt-2 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? 'Processing...' : 'Confirm Booking'}
          </button>

        </form>
      </div>
    </div>
  );
};

export default BookingModal;