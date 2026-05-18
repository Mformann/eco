import { useState, useEffect, useCallback } from 'react';
import { Plus, Edit2, Trash2, Percent, ChevronLeft, ChevronRight } from 'lucide-react';
import { getOffers, createOffer, updateOffer, deleteOffer } from '../../api/offers.js';
import { getProducts } from '../../api/products.js';
import { getCategories } from '../../api/categories.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';

function formatDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const emptyForm = { name: '', type: 'percentage', value: '', scope: 'site', targetIds: [], active: true, startDate: '', endDate: '' };

export default function OffersModule() {
  usePageTitle('Offers');
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 20;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);

  // For target selection
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  const fetchOffers = useCallback(async (pageVal) => {
    try {
      const data = await getOffers({ page: pageVal || 1, limit });
      setOffers(data.offers);
      setTotal(data.total);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load offers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchOffers(1); }, [fetchOffers]);

  // Fetch products + categories for target selector
  useEffect(() => {
    if (modalOpen) {
      getProducts({ limit: 500 }).then(data => setProducts(data.products || [])).catch(() => {});
      getCategories().then(setCategories).catch(() => {});
    }
  }, [modalOpen]);

  function openAdd() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setModalOpen(true);
    setError('');
  }

  function openEdit(offer) {
    setEditingId(offer.id);
    setForm({
      name: offer.name,
      type: offer.type,
      value: String(offer.value),
      scope: offer.scope,
      targetIds: JSON.parse(offer.targetIds || '[]'),
      active: offer.active,
      startDate: offer.startDate ? offer.startDate.slice(0, 10) : '',
      endDate: offer.endDate ? offer.endDate.slice(0, 10) : '',
    });
    setModalOpen(true);
    setError('');
  }

  function update(field, value) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  function toggleTarget(id) {
    setForm(prev => ({
      ...prev,
      targetIds: prev.targetIds.includes(id)
        ? prev.targetIds.filter(t => t !== id)
        : [...prev.targetIds, id],
    }));
  }

  async function handleSave() {
    if (!form.name || !form.value) {
      setError('Name and value are required');
      return;
    }
    if (form.scope !== 'site' && form.targetIds.length === 0) {
      setError('Select at least one target');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        value: Number(form.value),
        startDate: form.startDate || null,
        endDate: form.endDate || null,
      };

      if (editingId) {
        await updateOffer(editingId, payload);
      } else {
        await createOffer(payload);
      }
      setModalOpen(false);
      await fetchOffers(page);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save offer');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Are you sure you want to delete this offer?')) return;
    setError('');
    try {
      await deleteOffer(id);
      await fetchOffers(page);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete offer');
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Offers & Discounts</h1>
          <p className="text-gray-500 text-sm mt-1">{total} offers total</p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
        >
          <Plus className="h-4 w-4" /> New Offer
        </button>
      </div>

      {error && !modalOpen && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-5 py-3 font-medium text-gray-500">Name</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Discount</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Scope</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Dates</th>
                <th className="text-center px-5 py-3 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {offers.map(offer => {
                const targets = JSON.parse(offer.targetIds || '[]');
                const isActive = offer.active && (!offer.endDate || new Date(offer.endDate) >= new Date());
                return (
                  <tr key={offer.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{offer.name}</p>
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-semibold text-green-600">
                        {offer.type === 'percentage' ? `${offer.value}%` : `₹${offer.value}`} OFF
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={offer.scope === 'site' ? 'info' : offer.scope === 'category' ? 'warning' : 'default'} className="capitalize">
                        {offer.scope}
                      </Badge>
                      {targets.length > 0 && (
                        <span className="text-xs text-gray-400 ml-1">({targets.length})</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={isActive ? 'success' : 'warning'}>
                        {isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-gray-500 text-xs">
                      {formatDate(offer.startDate)} — {formatDate(offer.endDate)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => openEdit(offer)} className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg">
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleDelete(offer.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {offers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                    <Percent className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                    No offers yet. Create one to get started.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {total > limit && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500">
            Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { const p = page - 1; setPage(p); fetchOffers(p); }}
              disabled={page <= 1}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm text-gray-700 font-medium px-2">
              Page {page} of {Math.ceil(total / limit)}
            </span>
            <button
              onClick={() => { const p = page + 1; setPage(p); fetchOffers(p); }}
              disabled={page >= Math.ceil(total / limit)}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <Modal isOpen={true} title={editingId ? 'Edit Offer' : 'New Offer'} onClose={() => setModalOpen(false)} size="lg">
          <div className="space-y-4">
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Offer Name *</label>
              <input type="text" value={form.name} onChange={e => update('name', e.target.value)}
                placeholder="e.g. Summer Sale 20%" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Discount Type</label>
                <select value={form.type} onChange={e => update('type', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue">
                  <option value="percentage">Percentage (%)</option>
                  <option value="flat">Flat Amount (₹)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Value {form.type === 'percentage' ? '(%)' : '(₹)'} *
                </label>
                <input type="number" step="0.01" value={form.value} onChange={e => update('value', e.target.value)}
                  placeholder={form.type === 'percentage' ? '10' : '50'}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Scope</label>
              <select value={form.scope} onChange={e => { update('scope', e.target.value); update('targetIds', []); }}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue">
                <option value="site">Site-wide (all products)</option>
                <option value="category">Specific Categories</option>
                <option value="product">Specific Products</option>
              </select>
            </div>

            {/* Target selector */}
            {form.scope === 'product' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Select Products</label>
                <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-lg p-2 space-y-1">
                  {products.map(p => (
                    <label key={p.id} className="flex items-center gap-2 px-2 py-1 hover:bg-gray-50 rounded text-sm cursor-pointer">
                      <input type="checkbox" checked={form.targetIds.includes(p.id)} onChange={() => toggleTarget(p.id)} className="rounded border-gray-300" />
                      <span className="text-gray-700">{p.name}</span>
                      <span className="text-gray-400 text-xs ml-auto">${p.basePrice}</span>
                    </label>
                  ))}
                </div>
                {form.targetIds.length > 0 && <p className="text-xs text-gray-500 mt-1">{form.targetIds.length} selected</p>}
              </div>
            )}

            {form.scope === 'category' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Select Categories</label>
                <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-lg p-2 space-y-1">
                  {categories.map(c => (
                    <label key={c.id} className="flex items-center gap-2 px-2 py-1 hover:bg-gray-50 rounded text-sm cursor-pointer">
                      <input type="checkbox" checked={form.targetIds.includes(c.id)} onChange={() => toggleTarget(c.id)} className="rounded border-gray-300" />
                      <span className="text-gray-700">{c.name}</span>
                    </label>
                  ))}
                </div>
                {form.targetIds.length > 0 && <p className="text-xs text-gray-500 mt-1">{form.targetIds.length} selected</p>}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                <input type="date" value={form.startDate} onChange={e => update('startDate', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
                <input type="date" value={form.endDate} onChange={e => update('endDate', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.active} onChange={e => update('active', e.target.checked)} className="rounded border-gray-300" />
              Active
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">
                Cancel
              </button>
              <button onClick={handleSave} disabled={saving}
                className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50">
                {saving ? 'Saving...' : editingId ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
