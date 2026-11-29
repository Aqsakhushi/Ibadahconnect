import { useState, useEffect } from 'react';
import API from '../api';
import toast from 'react-hot-toast';

const SERVICE_CATEGORIES = [
  'Umrah Badal',
  'Hajj Badal',
  'Water & Iftar',
  'Quran & Ibadah',
  'Orphans, Widows & Families',
  'Care & Comfort',
  'Sadaqah Jariya & Special',
  'Donation in Mecca',
];

const AdminPackages = () => {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('Umrah Badal');
  const [image, setImage] = useState('/images/noor.jpg');
  const [packages, setPackages] = useState([]);
  
  // Edit ke liye states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const fetchPackages = async () => {
    const res = await API.get('/packages/all');
    return Array.isArray(res.data) ? res.data : [];
  };

  useEffect(() => {
    fetchPackages().then(setPackages).catch((err) => {
      toast.error(err.response?.data?.message || 'Could not load services.');
    });
  }, []);

  const validatePackageForm = (excludeId = null) => {
    const errors = {};
    if (!title.trim()) errors.title = 'Service name is required.';
    else if (title.trim().length > 120) errors.title = 'Use 120 characters or fewer.';
    const numericPrice = Number(price);
    if (!price || !Number.isFinite(numericPrice) || numericPrice <= 0) errors.price = 'Enter a price greater than zero.';
    if (!category.trim()) errors.category = 'Choose a category.';
    if (!desc.trim()) errors.desc = 'Description is required.';
    else if (desc.trim().length > 3000) errors.desc = 'Use 3,000 characters or fewer.';
    if (!image.trim()) errors.image = 'Image path or URL is required.';
    else if (image.trim().startsWith('//') || (!image.trim().startsWith('/') && !/^https?:\/\/\S+$/i.test(image.trim()))) {
      errors.image = 'Enter a local image path or HTTP(S) URL.';
    }
    const duplicate = packages.some((item) =>
      item._id !== excludeId &&
      String(item.title || '').trim().toLowerCase() === title.trim().toLowerCase() &&
      String(item.category || '').trim().toLowerCase() === category.trim().toLowerCase()
    );
    if (duplicate) errors.title = 'This service already exists in the selected category.';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddPackage = async (e) => {
    e.preventDefault();
    if (saving || !validatePackageForm()) return;
    setSaving(true);
    try {
      await API.post('/packages/add', { title, price: Number(price), desc, category, image });
      setTitle(''); setPrice(''); setDesc('');
      toast.success('Service added successfully.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add service.');
      return;
    } finally {
      setSaving(false);
    }
    try {
      setPackages(await fetchPackages());
    } catch (err) {
      toast.error('Service was saved, but the list could not refresh.');
    }
  };

  const handleDelete = async (id) => {
    if(window.confirm("Delete this package?")) {
      try {
        await API.delete(`/packages/delete/${id}`);
        setPackages(await fetchPackages());
        toast.success('Service deleted.');
      } catch (err) {
        toast.error(err.response?.data?.message || 'Could not delete service.');
      }
    }
  };

  const handleEditClick = (pkg) => {
    setEditingId(pkg._id);
    setTitle(pkg.title);
    setPrice(pkg.price);
    setDesc(pkg.desc);
    setCategory(pkg.category);
    setImage(pkg.image);
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleUpdatePackage = async (e) => {
    e.preventDefault();
    if (saving || !validatePackageForm(editingId)) return;
    setSaving(true);
    try {
      await API.put(`/packages/update/${editingId}`, { title, price: Number(price), desc, category, image });
      setIsModalOpen(false);
      setTitle(''); setPrice(''); setDesc('');
      toast.success('Service updated successfully.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update service.');
      return;
    } finally {
      setSaving(false);
    }
    try {
      setPackages(await fetchPackages());
    } catch (err) {
      toast.error('Service was updated, but the list could not refresh.');
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-white-800 mb-6">Manage Packages</h1>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Add New Package Form */}
        <div className="bg-white p-8 rounded-xl border border-gray-200 shadow-sm h-fit">
          <h3 className="text-lg font-bold text-gray-900 mb-6 pb-4 border-b">Add New Package</h3>
          <form onSubmit={handleAddPackage} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Title</label>
              <input type="text" maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); setFormErrors((current) => ({ ...current, title: '' })); }} aria-invalid={Boolean(formErrors.title)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required />
              {formErrors.title && <p className="mt-1 text-xs text-red-700">{formErrors.title}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Price (PKR)</label>
              <input type="number" min="0.01" step="0.01" value={price} onChange={(e) => { setPrice(e.target.value); setFormErrors((current) => ({ ...current, price: '' })); }} aria-invalid={Boolean(formErrors.price)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required />
              {formErrors.price && <p className="mt-1 text-xs text-red-700">{formErrors.price}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Category</label>
              <select value={category} onChange={(e) => { setCategory(e.target.value); setFormErrors((current) => ({ ...current, category: '' })); }} aria-invalid={Boolean(formErrors.category)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required>
                {category && !SERVICE_CATEGORIES.includes(category) && <option>{category}</option>}
                {SERVICE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Image Path</label>
              <input type="text" value={image} onChange={(e) => { setImage(e.target.value); setFormErrors((current) => ({ ...current, image: '' })); }} aria-invalid={Boolean(formErrors.image)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required />
              {formErrors.image && <p className="mt-1 text-xs text-red-700">{formErrors.image}</p>}
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Description</label>
              <textarea value={desc} maxLength={3000} onChange={(e) => { setDesc(e.target.value); setFormErrors((current) => ({ ...current, desc: '' })); }} aria-invalid={Boolean(formErrors.desc)} rows="3" className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900 resize-none" required></textarea>
              {formErrors.desc && <p className="mt-1 text-xs text-red-700">{formErrors.desc}</p>}
            </div>
            <button type="submit" disabled={saving} className="w-full bg-gray-900 text-white font-bold py-3 rounded-lg hover:bg-gray-800 disabled:opacity-60">{saving ? 'Saving…' : 'Add Package'}</button>
          </form>
        </div>

        {/* Existing Packages Table */}
        <div className="lg:col-span-2 bg-white p-8 rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
          <h3 className="text-lg font-bold text-gray-900 mb-6 pb-4 border-b">Existing Packages</h3>
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase border-b border-gray-200">
              <tr><th className="py-3 px-4">Title</th><th className="py-3 px-4">Category</th><th className="py-3 px-4">Price</th><th className="py-3 px-4 text-right">Actions</th></tr>
            </thead>
            <tbody>
              {packages.map(pkg => (
                <tr key={pkg._id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 font-bold text-gray-900">{pkg.title}</td>
                  <td className="py-3 px-4 text-gray-500">{pkg.category}</td>
                  <td className="py-3 px-4 text-gray-900 font-medium">PKR {pkg.price.toLocaleString()}</td>
                  <td className="py-3 px-4 text-right space-x-3">
                    <button onClick={() => handleEditClick(pkg)} className="text-gray-900 font-medium hover:underline text-xs">Edit</button>
                    <button onClick={() => handleDelete(pkg._id)} className="text-red-600 font-medium hover:underline text-xs">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Package Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl p-8 w-full max-w-lg">
            <div className="flex justify-between items-center mb-6 pb-4 border-b">
              <h2 className="text-xl font-bold text-gray-900">Edit Package</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-900 text-2xl">&times;</button>
            </div>
            
            <form onSubmit={handleUpdatePackage} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Title</label>
                <input type="text" maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); setFormErrors((current) => ({ ...current, title: '' })); }} aria-invalid={Boolean(formErrors.title)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required />
                {formErrors.title && <p className="mt-1 text-xs text-red-700">{formErrors.title}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Price (PKR)</label>
                  <input type="number" min="0.01" step="0.01" value={price} onChange={(e) => { setPrice(e.target.value); setFormErrors((current) => ({ ...current, price: '' })); }} aria-invalid={Boolean(formErrors.price)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required />
                  {formErrors.price && <p className="mt-1 text-xs text-red-700">{formErrors.price}</p>}
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Category</label>
                  <select value={category} onChange={(e) => { setCategory(e.target.value); setFormErrors((current) => ({ ...current, category: '' })); }} aria-invalid={Boolean(formErrors.category)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required>
                    {category && !SERVICE_CATEGORIES.includes(category) && <option>{category}</option>}
                    {SERVICE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Image Path</label>
                <input type="text" value={image} onChange={(e) => { setImage(e.target.value); setFormErrors((current) => ({ ...current, image: '' })); }} aria-invalid={Boolean(formErrors.image)} className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900" required />
                {formErrors.image && <p className="mt-1 text-xs text-red-700">{formErrors.image}</p>}
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Description</label>
                <textarea value={desc} maxLength={3000} onChange={(e) => { setDesc(e.target.value); setFormErrors((current) => ({ ...current, desc: '' })); }} aria-invalid={Boolean(formErrors.desc)} rows="3" className="w-full px-4 py-2.5 rounded-lg border border-gray-200 focus:outline-none focus:border-gray-900 resize-none" required></textarea>
                {formErrors.desc && <p className="mt-1 text-xs text-red-700">{formErrors.desc}</p>}
              </div>
              
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-6 py-2.5 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 bg-gray-900 text-white font-bold py-2.5 rounded-lg hover:bg-gray-800 disabled:opacity-60">{saving ? 'Saving…' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPackages;