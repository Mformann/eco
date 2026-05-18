import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Plus, Trash2, Send, Search } from 'lucide-react';
import { createEnquiry } from '../../../api/b2b.js';
import { getProducts } from '../../../api/products.js';
import usePageTitle from '../../../hooks/usePageTitle';

function emptyItem() {
  return { productId: '', productName: '', quantity: 1, notes: '' };
}

export default function NewEnquiryPage() {
  usePageTitle('New Enquiry');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialType = searchParams.get('type') === 'bulk' ? 'bulk' : 'quote';

  const [type, setType] = useState(initialType);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [items, setItems] = useState([emptyItem()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // When switching to bulk, collapse line items to 1 (backend enforces this).
  useEffect(() => {
    if (type === 'bulk' && items.length > 1) {
      setItems([items[0]]);
    }
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  function updateItem(idx, field, value) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  }

  function addItem() {
    if (type === 'bulk') return; // single-item enforced for bulk
    setItems((prev) => [...prev, emptyItem()]);
  }

  function removeItem(idx) {
    setItems((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!subject.trim()) { setError('Subject is required'); return; }
    if (items.some((i) => !i.productId)) { setError('Every line item must have a product selected'); return; }
    if (items.some((i) => !Number.isInteger(Number(i.quantity)) || Number(i.quantity) < 1)) {
      setError('Quantities must be positive integers');
      return;
    }
    if (type === 'bulk' && !targetDate) { setError('Bulk enquiries require a target date'); return; }

    setSaving(true);
    try {
      const payload = {
        type,
        subject: subject.trim(),
        message: message.trim(),
        items: items.map((i) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          notes: (i.notes || '').trim(),
        })),
        ...(type === 'bulk' && { targetDate: new Date(targetDate).toISOString() }),
      };
      const created = await createEnquiry(payload);
      navigate(`/account/enquiries/${created.id}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit enquiry');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">New Enquiry</h1>
        <p className="text-gray-500 text-sm mt-1">
          Tell us what you need. Our team will reply by email and in-app.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Type toggle */}
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">Enquiry type</label>
          <div className="flex flex-wrap gap-2">
            {[
              { value: 'quote', label: 'Quote Request', hint: 'Custom quote for one or multiple products' },
              { value: 'bulk', label: 'Bulk Order', hint: 'Large quantity of a single product with timeline' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setType(opt.value)}
                className={`flex-1 min-w-[160px] text-left px-4 py-3 rounded-xl border transition-colors ${
                  type === opt.value
                    ? 'border-brand-blue bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <p className="font-semibold text-sm text-gray-900">{opt.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{opt.hint}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Subject */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={200}
              required
              placeholder="Brief summary of what you need"
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>

          {type === 'bulk' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Target delivery date</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                required
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={5000}
              rows={4}
              placeholder="Add any relevant context — usage, customisation, delivery constraints…"
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
            />
          </div>
        </div>

        {/* Line items */}
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <label className="block text-sm font-medium text-gray-700">
              {type === 'bulk' ? 'Product' : 'Products'}
            </label>
            {type === 'quote' && (
              <button
                type="button"
                onClick={addItem}
                className="flex items-center gap-1 text-xs text-brand-blue font-medium hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add product
              </button>
            )}
          </div>

          <div className="space-y-3">
            {items.map((item, idx) => (
              <EnquiryItemRow
                key={idx}
                item={item}
                onChange={(field, value) => updateItem(idx, field, value)}
                onRemove={() => removeItem(idx)}
                canRemove={items.length > 1}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <Link to="/account/enquiries" className="text-sm text-gray-500 hover:text-gray-800">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-brand-blue/90 transition-colors disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {saving ? 'Submitting…' : 'Submit enquiry'}
          </button>
        </div>
      </form>
    </div>
  );
}

function EnquiryItemRow({ item, onChange, onRemove, canRemove }) {
  const [query, setQuery] = useState(item.productName || '');
  const [results, setResults] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef(null);

  // Keep the input in sync if the parent rebuilds the item
  useEffect(() => { setQuery(item.productName || ''); }, [item.productName]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query || query.length < 2 || query === item.productName) { setResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await getProducts({ search: query, limit: 8 });
        setResults(data.products || []);
        setShowDropdown(true);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [query, item.productName]);

  function selectProduct(p) {
    onChange('productId', p.id);
    onChange('productName', p.name);
    setQuery(p.name);
    setResults([]);
    setShowDropdown(false);
  }

  return (
    <div className="border border-gray-200 rounded-lg p-3 relative">
      <div className="grid grid-cols-1 md:grid-cols-[1fr_100px_auto] gap-3 items-start">
        {/* Product search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              onChange('productId', '');
              onChange('productName', '');
            }}
            onFocus={() => { if (results.length) setShowDropdown(true); }}
            onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
            placeholder="Search products by name…"
            className={`w-full pl-9 pr-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-1 ${
              item.productId ? 'border-green-300 focus:ring-green-400' : 'border-gray-200 focus:ring-brand-blue'
            }`}
          />
          {showDropdown && results.length > 0 && (
            <ul className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
              {results.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectProduct(p)}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-blue-50"
                  >
                    <span className="font-medium text-gray-800">{p.name}</span>
                    {p.sku && <span className="text-xs text-gray-400 ml-2">SKU: {p.sku}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searching && !results.length && query && (
            <p className="text-xs text-gray-400 mt-1">Searching…</p>
          )}
        </div>

        {/* Quantity */}
        <input
          type="number"
          min={1}
          step={1}
          value={item.quantity}
          onChange={(e) => onChange('quantity', e.target.value)}
          placeholder="Qty"
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-brand-blue"
        />

        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
            aria-label="Remove line item"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <input
        type="text"
        value={item.notes || ''}
        onChange={(e) => onChange('notes', e.target.value)}
        maxLength={500}
        placeholder="Notes (e.g. custom color, sizing)"
        className="w-full mt-2 px-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-brand-blue"
      />
    </div>
  );
}
