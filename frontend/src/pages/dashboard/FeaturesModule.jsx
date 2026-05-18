import { useState, useEffect, useRef, Fragment } from 'react';
import { Plus, ChevronDown, ChevronRight, Edit2, Trash2, X, ImagePlus, Filter } from 'lucide-react';
import { getFeatures, createFeature, updateFeature, deleteFeature } from '../../api/features.js';
import { getCategories } from '../../api/categories.js';
import { getSubcategories } from '../../api/subcategories.js';
import { uploadImages } from '../../api/upload.js';
import usePageTitle from '../../hooks/usePageTitle';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';

export default function FeaturesModule() {
  usePageTitle('Features');
  const [featureList, setFeatureList] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [filterSubcategoryId, setFilterSubcategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ name: '', type: 'select', affectsPrice: true, options: [], imageUrl: '', subcategoryId: '' });
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [newOptionPrice, setNewOptionPrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [imgUploading, setImgUploading] = useState(false);
  const imgInputRef = useRef(null);

  useEffect(() => {
    Promise.all([getFeatures(), getCategories(), getSubcategories()])
      .then(([feats, cats, subs]) => {
        setFeatureList(feats);
        setCategories(cats);
        setSubcategories(subs);
      })
      .finally(() => setLoading(false));
  }, []);

  function fetchFiltered(subcategoryId) {
    setFilterSubcategoryId(subcategoryId);
    setLoading(true);
    getFeatures(subcategoryId || undefined)
      .then(setFeatureList)
      .finally(() => setLoading(false));
  }

  function openAdd() {
    setForm({ name: '', type: 'select', affectsPrice: true, options: [], imageUrl: '', subcategoryId: filterSubcategoryId || '' });
    setNewOptionLabel(''); setNewOptionPrice(''); setModal('add');
  }

  function openEdit(feat) {
    setForm({ name: feat.name, type: feat.type, affectsPrice: feat.affectsPrice, options: [...feat.options], imageUrl: feat.imageUrl || '', subcategoryId: feat.subcategoryId || '' });
    setNewOptionLabel(''); setNewOptionPrice(''); setModal(feat);
  }

  async function handleFeatureImageUpload(e) {
    const files = e.target.files;
    if (!files?.length) return;
    setImgUploading(true);
    try {
      const urls = await uploadImages(Array.from(files));
      if (urls[0]) setForm(p => ({ ...p, imageUrl: urls[0] }));
    } catch {
      alert('Image upload failed');
    } finally {
      setImgUploading(false);
      if (imgInputRef.current) imgInputRef.current.value = '';
    }
  }

  function addOption() {
    if (!newOptionLabel.trim()) return;
    const opt = { id: `opt-new-${crypto.randomUUID()}`, label: newOptionLabel.trim(), priceModifier: parseFloat(newOptionPrice) || 0 };
    setForm(prev => ({ ...prev, options: [...prev.options, opt] }));
    setNewOptionLabel(''); setNewOptionPrice('');
  }

  function removeOption(optId) { setForm(prev => ({ ...prev, options: prev.options.filter(o => o.id !== optId) })); }

  async function save() {
    if (!form.name || !form.subcategoryId) return;
    setSaving(true);
    try {
      if (modal === 'add') {
        const newFeat = await createFeature(form);
        setFeatureList(prev => [...prev, newFeat]);
      } else {
        const updated = await updateFeature(modal.id, form);
        setFeatureList(prev => prev.map(f => f.id === modal.id ? updated : f));
      }
      setModal(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save feature');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Are you sure you want to delete this feature?')) return;
    try {
      await deleteFeature(id);
      setFeatureList(prev => prev.filter(f => f.id !== id));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete feature');
    }
  }

  async function toggleAffectsPrice(feat) {
    try {
      const updated = await updateFeature(feat.id, { ...feat, affectsPrice: !feat.affectsPrice });
      setFeatureList(prev => prev.map(f => f.id === feat.id ? updated : f));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to update feature');
    }
  }

  function getSubcategoryName(subcategoryId) {
    const sub = subcategories.find(s => s.id === subcategoryId);
    return sub ? sub.name : '';
  }

  if (loading) {
    return <div className="flex justify-center py-32"><div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" /></div>;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Product Features</h1>
          <p className="text-gray-500 text-sm mt-1">{featureList.length} features configured</p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors">
          <Plus className="h-4 w-4" /> Add Feature
        </button>
      </div>

      {/* Subcategory filter */}
      <div className="flex items-center gap-3 mb-4">
        <Filter className="h-4 w-4 text-gray-400" />
        <select
          value={filterSubcategoryId}
          onChange={e => fetchFiltered(e.target.value)}
          className="border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="">All Subcategories</option>
          {categories.map(cat => (
            <optgroup key={cat.id} label={cat.name}>
              {subcategories.filter(s => s.categoryId === cat.id).map(sub => (
                <option key={sub.id} value={sub.id}>{sub.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="text-left px-5 py-3 font-medium text-gray-500 w-8"></th>
              <th className="text-left px-5 py-3 font-medium text-gray-500">Feature Name</th>
              <th className="text-left px-5 py-3 font-medium text-gray-500">Subcategory</th>
              <th className="text-left px-5 py-3 font-medium text-gray-500">Type</th>
              <th className="text-left px-5 py-3 font-medium text-gray-500">Options</th>
              <th className="text-left px-5 py-3 font-medium text-gray-500">Affects Price</th>
              <th className="text-center px-5 py-3 font-medium text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody>
            {featureList.map(feat => (
              <Fragment key={feat.id}>
                <tr className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer transition-colors" onClick={() => setExpandedId(expandedId === feat.id ? null : feat.id)}>
                  <td className="px-3 py-3 text-gray-400">{expandedId === feat.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
                  <td className="px-5 py-3 font-medium text-gray-900">{feat.name}</td>
                  <td className="px-5 py-3 text-gray-500 text-xs">{feat.subcategory?.name || getSubcategoryName(feat.subcategoryId) || '—'}</td>
                  <td className="px-5 py-3"><Badge variant={feat.type === 'select' ? 'info' : 'orange'} className="capitalize">{feat.type}</Badge></td>
                  <td className="px-5 py-3 text-gray-500">{feat.options.length} options</td>
                  <td className="px-5 py-3">
                    <button onClick={e => { e.stopPropagation(); toggleAffectsPrice(feat); }} className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${feat.affectsPrice ? 'bg-brand-orange' : 'bg-gray-200'}`}>
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${feat.affectsPrice ? 'translate-x-5' : 'translate-x-0.5'}`} />
                    </button>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={e => { e.stopPropagation(); openEdit(feat); }} className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg"><Edit2 className="h-4 w-4" /></button>
                      <button onClick={e => { e.stopPropagation(); handleDelete(feat.id); }} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
                {expandedId === feat.id && (
                  <tr key={`${feat.id}-expanded`} className="bg-blue-50 border-b border-blue-100">
                    <td colSpan={7} className="px-8 py-4">
                      <div className="flex flex-wrap gap-2">
                        {feat.options.map(opt => (
                          <div key={opt.id} className="flex items-center gap-1 px-3 py-1.5 bg-white border border-blue-200 rounded-lg text-sm">
                            <span className="font-medium text-gray-800">{opt.label}</span>
                            {opt.priceModifier !== 0 && <span className="text-brand-orange text-xs">(+₹{opt.priceModifier.toFixed(2)})</span>}
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {modal !== null && (
        <Modal isOpen={true} title={modal === 'add' ? 'Add Feature' : `Edit Feature: ${modal.name}`} onClose={() => setModal(null)} size="md">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Feature Name *</label>
              <input type="text" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Size, Color, Material..." className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Subcategory *</label>
              <select
                value={form.subcategoryId}
                onChange={e => setForm(p => ({ ...p, subcategoryId: e.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
              >
                <option value="">Select subcategory...</option>
                {categories.map(cat => (
                  <optgroup key={cat.id} label={cat.name}>
                    {subcategories.filter(s => s.categoryId === cat.id).map(sub => (
                      <option key={sub.id} value={sub.id}>{sub.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Type</label>
                <select value={form.type} onChange={e => setForm(p => ({ ...p, type: e.target.value }))} className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue">
                  <option value="select">Select (single)</option>
                  <option value="multiselect">Multiselect</option>
                </select>
              </div>
              <div className="flex items-center gap-2 pt-7">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={form.affectsPrice} onChange={e => setForm(p => ({ ...p, affectsPrice: e.target.checked }))} className="sr-only peer" />
                  <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-orange"></div>
                </label>
                <span className="text-sm text-gray-700">Affects Price</span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Feature Image <span className="text-gray-400 font-normal">(optional)</span></label>
              <div className="flex items-center gap-3">
                {form.imageUrl ? (
                  <>
                    <img src={form.imageUrl} alt="" className="w-16 h-16 rounded-lg object-cover border border-gray-200" onError={e => { e.target.style.opacity = '0.3'; }} />
                    <button type="button" onClick={() => setForm(p => ({ ...p, imageUrl: '' }))} className="text-sm text-red-500 hover:text-red-700">Remove</button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => imgInputRef.current?.click()}
                    disabled={imgUploading}
                    className="flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg text-sm text-gray-500 hover:border-brand-blue hover:text-brand-blue transition-colors disabled:opacity-40"
                  >
                    <ImagePlus className="h-4 w-4" />
                    {imgUploading ? 'Uploading...' : 'Upload image'}
                  </button>
                )}
                <input ref={imgInputRef} type="file" accept="image/*" className="hidden" onChange={handleFeatureImageUpload} />
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Options</h3>
              <div className="space-y-2 mb-3 max-h-40 overflow-y-auto">
                {form.options.map(opt => (
                  <div key={opt.id} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
                    <span className="flex-1 text-sm text-gray-800">{opt.label}</span>
                    {opt.priceModifier !== 0 && <span className="text-xs text-brand-orange">+₹{opt.priceModifier.toFixed(2)}</span>}
                    <button onClick={() => removeOption(opt.id)} className="text-red-400 hover:text-red-600"><X className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input type="text" placeholder="Option label" value={newOptionLabel} onChange={e => setNewOptionLabel(e.target.value)} onKeyDown={e => e.key === 'Enter' && addOption()} className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                <input type="number" step="0.01" placeholder="Price +₹" value={newOptionPrice} onChange={e => setNewOptionPrice(e.target.value)} className="w-24 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                <button onClick={addOption} className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="flex gap-3 justify-end pt-2">
              <button onClick={() => setModal(null)} className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200">Cancel</button>
              <button onClick={save} disabled={!form.name || !form.subcategoryId || saving} className="px-4 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:bg-blue-800 disabled:opacity-40">
                {modal === 'add' ? 'Add Feature' : 'Save Changes'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
