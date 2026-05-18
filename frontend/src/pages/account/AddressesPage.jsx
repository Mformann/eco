import { useState, useEffect, useCallback } from 'react';
import { Plus, Save, X, Edit2, Trash2, MapPin, Star } from 'lucide-react';
import { getAddresses, createAddress, updateAddress, deleteAddress } from '../../api/addresses.js';
import usePageTitle from '../../hooks/usePageTitle';

const emptyAddress = { label: 'Home', line1: '', line2: '', city: '', state: '', pincode: '', isDefault: false, companyName: '', gstin: '' };

export default function AddressesPage() {
  usePageTitle('My Addresses');
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [addingNew, setAddingNew] = useState(false);
  const [newAddr, setNewAddr] = useState({ ...emptyAddress });
  const [editingId, setEditingId] = useState(null);
  const [editingData, setEditingData] = useState({});

  const fetchAddresses = useCallback(async () => {
    try {
      const data = await getAddresses();
      setAddresses(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load addresses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAddresses(); }, [fetchAddresses]);

  async function handleAdd(e) {
    e.preventDefault();
    if (!newAddr.line1 || !newAddr.city || !newAddr.state || !newAddr.pincode) {
      setError('Address line, city, state, and pincode are required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await createAddress(newAddr);
      setAddingNew(false);
      setNewAddr({ ...emptyAddress });
      await fetchAddresses();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to add address');
    } finally {
      setSaving(false);
    }
  }

  function startEdit(addr) {
    setEditingId(addr.id);
    setEditingData({
      label: addr.label,
      line1: addr.line1,
      line2: addr.line2,
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
      isDefault: addr.isDefault,
      companyName: addr.companyName || '',
      gstin: addr.gstin || '',
    });
    setError('');
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingData.line1 || !editingData.city || !editingData.state || !editingData.pincode) {
      setError('Address line, city, state, and pincode are required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateAddress(editingId, editingData);
      setEditingId(null);
      await fetchAddresses();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update address');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    setError('');
    try {
      await deleteAddress(id);
      await fetchAddresses();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete address');
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Addresses</h1>
          <p className="text-gray-500 text-sm">Manage your saved addresses</p>
        </div>
        {!addingNew && (
          <button
            onClick={() => { setAddingNew(true); setError(''); }}
            className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-brand-blue/90 transition-colors"
          >
            <Plus className="h-4 w-4" /> Add Address
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Add new address form */}
      {addingNew && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 mb-4">
          <h3 className="font-semibold text-gray-900 mb-4">New Address</h3>
          <AddressForm
            data={newAddr}
            onChange={setNewAddr}
            onSubmit={handleAdd}
            onCancel={() => { setAddingNew(false); setNewAddr({ ...emptyAddress }); }}
            saving={saving}
          />
        </div>
      )}

      {/* Address cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {addresses.map(addr => (
          <div key={addr.id} className="bg-white rounded-xl border border-gray-200 p-5 relative">
            {editingId === addr.id ? (
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Edit Address</h3>
                <AddressForm
                  data={editingData}
                  onChange={setEditingData}
                  onSubmit={handleSaveEdit}
                  onCancel={() => setEditingId(null)}
                  saving={saving}
                />
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-brand-blue" />
                    <span className="font-semibold text-gray-900 text-sm">{addr.label}</span>
                    {addr.isDefault && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-700 text-xs font-medium rounded-full">
                        <Star className="h-3 w-3" /> Default
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => startEdit(addr)} className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-brand-blue/10 rounded-lg">
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleDelete(addr.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {addr.companyName && <p className="text-sm text-gray-500 italic">{addr.companyName}</p>}
                <p className="text-sm text-gray-600">{addr.line1}</p>
                {addr.line2 && <p className="text-sm text-gray-600">{addr.line2}</p>}
                <p className="text-sm text-gray-600">{addr.city}, {addr.state} {addr.pincode}</p>
                {addr.gstin && <p className="text-xs text-gray-500 mt-1">GSTIN: {addr.gstin}</p>}
              </>
            )}
          </div>
        ))}
      </div>

      {addresses.length === 0 && !addingNew && (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <MapPin className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500">No addresses saved yet.</p>
          <button
            onClick={() => setAddingNew(true)}
            className="mt-3 text-sm text-brand-blue font-medium hover:underline"
          >
            Add your first address
          </button>
        </div>
      )}
    </div>
  );
}

function AddressForm({ data, onChange, onSubmit, onCancel, saving }) {
  function update(field, value) {
    onChange(prev => ({ ...prev, [field]: value }));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Label</label>
          <select
            value={data.label}
            onChange={e => update('label', e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          >
            <option value="Home">Home</option>
            <option value="Office">Office</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={data.isDefault || false}
              onChange={e => update('isDefault', e.target.checked)}
              className="rounded border-gray-300"
            />
            Set as default
          </label>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Company Name</label>
          <input
            type="text"
            value={data.companyName || ''}
            onChange={e => update('companyName', e.target.value)}
            placeholder="Optional (for B2B invoicing)"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">GSTIN</label>
          <input
            type="text"
            value={data.gstin || ''}
            onChange={e => update('gstin', e.target.value.toUpperCase())}
            placeholder="Optional — 15 char GST number"
            maxLength={15}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Address Line 1 *</label>
        <input
          type="text"
          value={data.line1}
          onChange={e => update('line1', e.target.value)}
          placeholder="Street address, building, etc."
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Address Line 2</label>
        <input
          type="text"
          value={data.line2}
          onChange={e => update('line2', e.target.value)}
          placeholder="Apartment, floor, landmark (optional)"
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
        />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">City *</label>
          <input
            type="text"
            value={data.city}
            onChange={e => update('city', e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">State *</label>
          <input
            type="text"
            value={data.state}
            onChange={e => update('state', e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Pincode *</label>
          <input
            type="text"
            value={data.pincode}
            onChange={e => update('pincode', e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
          />
        </div>
      </div>
      <div className="flex items-center gap-2 pt-2">
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-brand-blue/90 transition-colors disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-2 px-4 py-2 text-gray-600 text-sm font-medium hover:bg-gray-100 rounded-lg transition-colors"
        >
          <X className="h-4 w-4" />
          Cancel
        </button>
      </div>
    </form>
  );
}
