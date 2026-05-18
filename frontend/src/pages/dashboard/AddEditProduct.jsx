import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, Send, Image, Plus, Trash2, X, GripVertical } from 'lucide-react';
import { getProduct, createProduct, updateProduct } from '../../api/products.js';
import { getCategories } from '../../api/categories.js';
import { getSubcategories } from '../../api/subcategories.js';
import { getFeatures } from '../../api/features.js';
import { getUnits } from '../../api/units.js';
import { getTaxConfigs } from '../../api/settings.js';
import { uploadImages } from '../../api/upload.js';
import usePageTitle from '../../hooks/usePageTitle';
import StepIndicator from '../../components/ui/StepIndicator';

// Common HSN codes for the packaging industry — rendered in a <datalist>
// beneath the HSN input so admins get native autocomplete.
const COMMON_HSN_CODES = [
  { code: '4819', label: 'Cartons, boxes, cases (paper/board)' },
  { code: '4821', label: 'Paper & paperboard labels' },
  { code: '4818', label: 'Toilet/tissue/napkin paper' },
  { code: '4810', label: 'Paper & paperboard, coated' },
  { code: '3919', label: 'Self-adhesive tapes & strips' },
  { code: '3923', label: 'Articles for the conveyance/packing of goods, plastic' },
  { code: '3926', label: 'Other articles of plastics' },
  { code: '4202', label: 'Trunks, cases, bags' },
];

const STEPS = ['Basic Info', 'Features', 'Pricing', 'Images', 'Marketing', 'SEO'];

const defaultForm = {
  name: '',
  sku: '',
  description: '',
  subcategoryId: '',
  status: 'active',
  featured: false,
  selectedFeatures: [],
  productFeatureOverrides: {},
  basePrice: '',
  unit: 'pieces',
  stock: '',
  lowStockThreshold: 5,
  gstRate: 18,
  hsnCode: '',
  weightGrams: 500,
  bulkPricing: [],
  imageUrls: [''],
  // Marketing overrides (empty = inherit from StoreSettings)
  metaPixelIdOverride: '',
  gaMeasurementIdOverride: '',
  tiktokPixelIdOverride: '',
  customPixelJson: '',
  seoTitle: '',
  metaDescription: '',
  slug: '',
  keywords: '',
};

function slugify(str) {
  // Match backend slug.js: NFD normalization + combining mark removal for accented chars
  const slug = str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return slug || `item-${crypto.randomUUID().slice(0, 8)}`;
}

function validateStep(step, form) {
  switch (step) {
    case 0: return form.name.trim() !== '' && form.subcategoryId !== '' && form.description.trim() !== '';
    case 1: return true;
    case 2: return form.basePrice !== '' && !isNaN(parseFloat(form.basePrice));
    case 3: return Array.isArray(form.imageUrls) && form.imageUrls.some(url => url.trim() !== '');
    case 4: {
      // Marketing: validate customPixelJson is valid JSON (or empty)
      if (!form.customPixelJson || form.customPixelJson.trim() === '') return true;
      try { JSON.parse(form.customPixelJson); return true; } catch { return false; }
    }
    case 5: return form.seoTitle.trim() !== '';
    default: return true;
  }
}

export default function AddEditProduct() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;
  usePageTitle(isEdit ? 'Edit Product' : 'New Product');

  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState(defaultForm);
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [features, setFeatures] = useState([]);
  const [units, setUnits] = useState([]);
  const [taxConfigs, setTaxConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [existingName, setExistingName] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [cats, subs, unitList, taxes] = await Promise.all([
          getCategories(),
          getSubcategories(),
          getUnits(),
          // Tax configs are admin-only; fail-soft so the form still loads for editors
          // (their tax fields just won't have a dropdown shortcut).
          getTaxConfigs().catch(() => []),
        ]);
        setCategories(cats);
        setSubcategories(subs);
        setUnits(unitList);
        setTaxConfigs(Array.isArray(taxes) ? taxes : []);

        if (isEdit) {
          const prod = await getProduct(id, { include: 'features' });
          setExistingName(prod.name);

          // Fetch features for this product's subcategory
          const feats = await getFeatures(prod.subcategoryId);
          setFeatures(feats);

          // Build per-product overrides from featureDetails
          const overrides = {};
          if (prod.featureDetails) {
            prod.featureDetails.forEach(fd => {
              if (fd.isCustomized) {
                overrides[fd.id] = { options: fd.options };
              }
            });
          }

          const featureImgs = feats
            .filter(f => prod.features.includes(f.id) && f.imageUrl)
            .map(f => f.imageUrl);
          const baseImgs = prod.images.filter(u => u.trim() !== '');
          const mergedImgs = [...new Set([...baseImgs, ...featureImgs])];
          setFormData({
            ...defaultForm,
            name: prod.name,
            sku: prod.sku || '',
            description: prod.description || '',
            subcategoryId: prod.subcategoryId,
            status: prod.status,
            featured: prod.featured,
            selectedFeatures: prod.features,
            productFeatureOverrides: overrides,
            basePrice: String(prod.basePrice),
            unit: prod.unit,
            stock: prod.stock != null ? String(prod.stock) : '',
            lowStockThreshold: prod.lowStockThreshold ?? 5,
            gstRate: prod.gstRate ?? 18,
            hsnCode: prod.hsnCode || '',
            weightGrams: prod.weightGrams ?? 500,
            imageUrls: mergedImgs.length ? mergedImgs : [''],
            metaPixelIdOverride: prod.metaPixelIdOverride || '',
            gaMeasurementIdOverride: prod.gaMeasurementIdOverride || '',
            tiktokPixelIdOverride: prod.tiktokPixelIdOverride || '',
            customPixelJson: prod.customPixelJson && prod.customPixelJson !== '{}' ? prod.customPixelJson : '',
            seoTitle: prod.seoTitle || '',
            metaDescription: prod.metaDescription || '',
            slug: prod.slug || slugify(prod.name),
            keywords: prod.keywords || '',
            bulkPricing: (prod.bulkPricingTiers || []).map(t => ({
              qty: String(t.minQuantity),
              price: String(t.pricePerUnit),
              label: t.label || '',
            })),
          });
        }
      } catch (err) {
        setFetchError(err.response?.data?.error || err.message || 'Failed to load product data');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id, isEdit]);

  // Re-fetch features when subcategory changes (only for new products)
  useEffect(() => {
    if (isEdit) return;
    if (!formData.subcategoryId) {
      setFeatures([]);
      return;
    }
    getFeatures(formData.subcategoryId).then(setFeatures);
  }, [formData.subcategoryId, isEdit]);

  function update(field, value) {
    setFormData(prev => ({ ...prev, [field]: value }));
  }

  function buildPayload() {
    return {
      name: formData.name,
      sku: formData.sku,
      description: formData.description,
      subcategoryId: formData.subcategoryId,
      status: formData.status,
      featured: formData.featured,
      features: formData.selectedFeatures,
      productFeatureOverrides: formData.productFeatureOverrides,
      basePrice: parseFloat(formData.basePrice),
      unit: formData.unit,
      stock: formData.stock !== '' ? parseInt(formData.stock, 10) : 0,
      lowStockThreshold: parseInt(formData.lowStockThreshold, 10) || 5,
      gstRate: parseFloat(formData.gstRate),
      hsnCode: formData.hsnCode,
      weightGrams: parseInt(formData.weightGrams, 10) || 500,
      images: formData.imageUrls.filter(u => u.trim() !== ''),
      metaPixelIdOverride: formData.metaPixelIdOverride.trim(),
      gaMeasurementIdOverride: formData.gaMeasurementIdOverride.trim(),
      tiktokPixelIdOverride: formData.tiktokPixelIdOverride.trim(),
      customPixelJson: formData.customPixelJson.trim() || '{}',
      seoTitle: formData.seoTitle,
      metaDescription: formData.metaDescription,
      slug: formData.slug,
      keywords: formData.keywords,
      bulkPricing: formData.bulkPricing
        .filter(t => t.qty !== '' && t.price !== '')
        .map(t => ({
          minQuantity: parseInt(t.qty, 10),
          pricePerUnit: parseFloat(t.price),
          label: t.label || '',
        })),
    };
  }

  async function handleSaveDraft() {
    setSaving(true);
    try {
      if (isEdit) {
        await updateProduct(id, buildPayload());
      } else {
        const created = await createProduct(buildPayload());
        // Navigate to edit URL so subsequent saves update instead of creating duplicates
        navigate(`/dashboard/products/${created.id}/edit`, { replace: true });
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish() {
    setSaving(true);
    try {
      if (isEdit) {
        await updateProduct(id, buildPayload());
      } else {
        await createProduct(buildPayload());
      }
      navigate('/dashboard/products');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save');
      setSaving(false);
    }
  }

  function addBulkTier() {
    update('bulkPricing', [...formData.bulkPricing, { qty: '', price: '' }]);
  }

  function updateBulkTier(i, field, value) {
    const updated = formData.bulkPricing.map((tier, idx) =>
      idx === i ? { ...tier, [field]: value } : tier
    );
    update('bulkPricing', updated);
  }

  function removeBulkTier(i) {
    update('bulkPricing', formData.bulkPricing.filter((_, idx) => idx !== i));
  }

  function addImageUrl() {
    update('imageUrls', [...formData.imageUrls, '']);
  }

  function updateImageUrl(i, value) {
    const updated = formData.imageUrls.map((u, idx) => idx === i ? value : u);
    update('imageUrls', updated);
  }

  function removeImageUrl(i) {
    update('imageUrls', formData.imageUrls.filter((_, idx) => idx !== i));
  }

  function toggleFeature(fId) {
    const feat = features.find(f => f.id === fId);
    const current = formData.selectedFeatures;
    const isRemoving = current.includes(fId);
    const newSelected = isRemoving ? current.filter(f => f !== fId) : [...current, fId];

    // Clear override when deselecting
    const newOverrides = { ...formData.productFeatureOverrides };
    if (isRemoving) delete newOverrides[fId];

    setFormData(prev => ({ ...prev, selectedFeatures: newSelected, productFeatureOverrides: newOverrides }));

    if (feat?.imageUrl) {
      const imgs = formData.imageUrls.filter(u => u.trim() !== '');
      if (isRemoving) {
        const without = formData.imageUrls.filter(u => u !== feat.imageUrl);
        update('imageUrls', without.length ? without : ['']);
      } else if (!imgs.includes(feat.imageUrl)) {
        update('imageUrls', [...imgs, feat.imageUrl]);
      }
    }
  }

  function updateFeatureOverride(fId, options) {
    setFormData(prev => ({
      ...prev,
      productFeatureOverrides: {
        ...prev.productFeatureOverrides,
        [fId]: { options },
      },
    }));
  }

  function clearFeatureOverride(fId) {
    setFormData(prev => {
      const newOverrides = { ...prev.productFeatureOverrides };
      delete newOverrides[fId];
      return { ...prev, productFeatureOverrides: newOverrides };
    });
  }

  const canNext = validateStep(currentStep, formData);

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <p className="text-red-600 font-medium">{fetchError}</p>
        <button
          onClick={() => { setFetchError(null); setLoading(true); window.location.reload(); }}
          className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {isEdit ? 'Edit Product' : 'Add New Product'}
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {isEdit ? `Editing: ${existingName}` : 'Fill in the details below to add a product'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleSaveDraft}
            disabled={saving}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors border ${
              saved ? 'bg-green-50 border-green-300 text-green-700' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
            } disabled:opacity-60`}
          >
            <Save className="h-4 w-4" /> {saved ? 'Saved!' : 'Save Draft'}
          </button>
          {currentStep === STEPS.length - 1 && (
            <button
              onClick={handlePublish}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2.5 bg-brand-orange text-white text-sm font-semibold rounded-xl hover:bg-orange-600 transition-colors disabled:opacity-60"
            >
              <Send className="h-4 w-4" /> Publish
            </button>
          )}
        </div>
      </div>

      {/* Step Indicator */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <StepIndicator
          steps={STEPS}
          currentStep={currentStep}
          onStepClick={(i) => i < currentStep && setCurrentStep(i)}
        />
      </div>

      {/* Step Content */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        {currentStep === 0 && <StepBasicInfo formData={formData} update={update} subcategories={subcategories} categories={categories} />}
        {currentStep === 1 && <StepFeatures formData={formData} features={features} toggleFeature={toggleFeature} updateFeatureOverride={updateFeatureOverride} clearFeatureOverride={clearFeatureOverride} />}
        {currentStep === 2 && <StepPricing formData={formData} update={update} addBulkTier={addBulkTier} updateBulkTier={updateBulkTier} removeBulkTier={removeBulkTier} units={units} taxConfigs={taxConfigs} />}
        {currentStep === 3 && <StepImages formData={formData} update={update} addImageUrl={addImageUrl} updateImageUrl={updateImageUrl} removeImageUrl={removeImageUrl} />}
        {currentStep === 4 && <StepMarketing formData={formData} update={update} />}
        {currentStep === 5 && <StepSEO formData={formData} update={update} />}
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between mt-6">
        <button
          onClick={() => setCurrentStep(s => Math.max(0, s - 1))}
          disabled={currentStep === 0}
          className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 disabled:opacity-40 transition-colors"
        >
          Previous
        </button>
        <span className="text-sm text-gray-400">Step {currentStep + 1} of {STEPS.length}</span>
        {currentStep < STEPS.length - 1 ? (
          <button
            onClick={() => setCurrentStep(s => Math.min(STEPS.length - 1, s + 1))}
            disabled={!canNext}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-brand-blue rounded-xl hover:bg-blue-800 disabled:opacity-40 transition-colors"
          >
            Next Step
          </button>
        ) : (
          <button
            onClick={handlePublish}
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-brand-orange rounded-xl hover:bg-orange-600 transition-colors disabled:opacity-60"
          >
            Publish Product
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Step components (unchanged) ──────────────────────────────────────────────

function StepBasicInfo({ formData, update, subcategories, categories }) {
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-gray-900">Basic Information</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Product Name *</label>
          <input
            type="text"
            value={formData.name}
            onChange={e => update('name', e.target.value)}
            placeholder="e.g. Heavy-Duty Corrugated Box"
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">SKU</label>
          <input
            type="text"
            value={formData.sku}
            onChange={e => update('sku', e.target.value)}
            placeholder="e.g. PKG-BOX-001"
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
          <p className="text-xs text-gray-400 mt-1">Unique product identifier</p>
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Description</label>
          <textarea
            value={formData.description}
            onChange={e => update('description', e.target.value)}
            rows={4}
            placeholder="Product description..."
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue resize-none"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Subcategory *</label>
          <select
            value={formData.subcategoryId}
            onChange={e => update('subcategoryId', e.target.value)}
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
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Status</label>
          <select
            value={formData.status}
            onChange={e => update('status', e.target.value)}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={formData.featured}
              onChange={e => update('featured', e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-orange"></div>
          </label>
          <span className="text-sm font-medium text-gray-700">Featured Product</span>
        </div>
      </div>
    </div>
  );
}

function StepFeatures({ formData, features, toggleFeature, updateFeatureOverride, clearFeatureOverride }) {
  const [expandedFeatureId, setExpandedFeatureId] = useState(null);
  const [editingOptionLabel, setEditingOptionLabel] = useState('');
  const [editingOptionPrice, setEditingOptionPrice] = useState('');

  function addCustomOption(fId) {
    if (!editingOptionLabel.trim()) return;
    const override = formData.productFeatureOverrides[fId];
    const currentOptions = override?.options || [];
    updateFeatureOverride(fId, [
      ...currentOptions,
      { id: `opt-custom-${crypto.randomUUID()}`, label: editingOptionLabel.trim(), priceModifier: parseFloat(editingOptionPrice) || 0 },
    ]);
    setEditingOptionLabel('');
    setEditingOptionPrice('');
  }

  function removeCustomOption(fId, optId) {
    const override = formData.productFeatureOverrides[fId];
    const updated = (override?.options || []).filter(o => o.id !== optId);
    if (updated.length === 0) {
      clearFeatureOverride(fId);
    } else {
      updateFeatureOverride(fId, updated);
    }
  }

  function startCustomizing(feat) {
    // Pre-populate with the feature's default options
    updateFeatureOverride(feat.id, feat.options.map(o => ({ ...o })));
    setExpandedFeatureId(feat.id);
    setEditingOptionLabel('');
    setEditingOptionPrice('');
  }

  if (!formData.subcategoryId) {
    return (
      <div className="space-y-5">
        <h2 className="text-lg font-semibold text-gray-900">Product Features</h2>
        <p className="text-sm text-gray-400 italic">Select a subcategory in the Basic Info step to see available features.</p>
      </div>
    );
  }

  if (features.length === 0) {
    return (
      <div className="space-y-5">
        <h2 className="text-lg font-semibold text-gray-900">Product Features</h2>
        <p className="text-sm text-gray-400 italic">No features are configured for the selected subcategory yet. Add features in the Features section of the dashboard.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-gray-900">Product Features</h2>
      <p className="text-sm text-gray-500">Select which configuration options apply to this product. You can also customize the options per product.</p>
      <div className="space-y-3">
        {features.map(feat => {
          const selected = formData.selectedFeatures.includes(feat.id);
          const override = formData.productFeatureOverrides[feat.id];
          const isCustomized = !!override;
          const isExpanded = expandedFeatureId === feat.id;
          const effectiveOptions = override?.options || feat.options;

          return (
            <div key={feat.id} className={`rounded-xl border transition-all ${selected ? 'border-brand-blue' : 'border-gray-200'}`}>
              {/* Feature header row */}
              <label className={`flex items-start gap-3 p-4 cursor-pointer ${selected ? 'bg-blue-50' : 'hover:bg-gray-50'} rounded-xl`}>
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => {
                    toggleFeature(feat.id);
                    if (isExpanded) setExpandedFeatureId(null);
                  }}
                  className="mt-0.5 rounded border-gray-300 text-brand-blue focus:ring-brand-blue"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-gray-900">{feat.name}</p>
                    {isCustomized && (
                      <span className="text-xs px-1.5 py-0.5 bg-brand-orange/10 text-brand-orange rounded font-medium">custom options</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {feat.type} • {effectiveOptions.length} options
                    {feat.affectsPrice && ' • Affects price'}
                  </p>
                </div>
                {feat.imageUrl && (
                  <img
                    src={feat.imageUrl}
                    alt={feat.name}
                    className="w-10 h-10 rounded-lg object-cover border border-gray-200 shrink-0"
                    onError={e => { e.target.style.opacity = '0'; }}
                  />
                )}
              </label>

              {/* Per-product option editor — only visible when feature is selected */}
              {selected && (
                <div className="border-t border-gray-100 px-4 pb-4 pt-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-gray-600">
                      {isCustomized ? 'Custom options for this product:' : 'Default options:'}
                    </span>
                    <div className="flex gap-2">
                      {!isCustomized && (
                        <button
                          type="button"
                          onClick={() => startCustomizing(feat)}
                          className="text-xs text-brand-blue hover:text-blue-700 font-medium"
                        >
                          Customize options
                        </button>
                      )}
                      {isCustomized && (
                        <>
                          <button
                            type="button"
                            onClick={() => setExpandedFeatureId(isExpanded ? null : feat.id)}
                            className="text-xs text-brand-blue hover:text-blue-700 font-medium"
                          >
                            {isExpanded ? 'Collapse' : 'Edit options'}
                          </button>
                          <button
                            type="button"
                            onClick={() => { clearFeatureOverride(feat.id); setExpandedFeatureId(null); }}
                            className="text-xs text-gray-400 hover:text-red-500"
                          >
                            Reset to defaults
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Options preview (non-editing) */}
                  {!isExpanded && (
                    <div className="flex flex-wrap gap-1.5">
                      {effectiveOptions.map(opt => (
                        <span key={opt.id} className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded-lg">
                          {opt.label}{opt.priceModifier !== 0 && <span className="text-brand-orange ml-1">+₹{opt.priceModifier.toFixed(2)}</span>}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Editable options (expanded) */}
                  {isExpanded && isCustomized && (
                    <div className="space-y-2">
                      {override.options.map(opt => (
                        <div key={opt.id} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
                          <span className="flex-1 text-sm text-gray-800">{opt.label}</span>
                          {opt.priceModifier !== 0 && <span className="text-xs text-brand-orange">+₹{opt.priceModifier.toFixed(2)}</span>}
                          <button
                            type="button"
                            onClick={() => removeCustomOption(feat.id, opt.id)}
                            className="text-red-400 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <div className="flex gap-2 mt-2">
                        <input
                          type="text"
                          placeholder="Option label"
                          value={editingOptionLabel}
                          onChange={e => setEditingOptionLabel(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && addCustomOption(feat.id)}
                          className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                        />
                        <input
                          type="number"
                          step="0.01"
                          placeholder="Price +₹"
                          value={editingOptionPrice}
                          onChange={e => setEditingOptionPrice(e.target.value)}
                          className="w-24 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                        />
                        <button
                          type="button"
                          onClick={() => addCustomOption(feat.id)}
                          className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StepPricing({ formData, update, addBulkTier, updateBulkTier, removeBulkTier, units, taxConfigs }) {
  function applyTaxConfig(configId) {
    if (!configId) return;
    const cfg = taxConfigs.find(c => c.id === configId);
    if (!cfg) return;
    update('gstRate', String(cfg.gstRate));
    update('hsnCode', cfg.hsnCode || '');
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-gray-900">Pricing</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Base Price (₹) *</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={formData.basePrice}
            onChange={e => update('basePrice', e.target.value)}
            placeholder="0.00"
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">Unit</label>
          <select
            value={formData.unit}
            onChange={e => update('unit', e.target.value)}
            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            {units.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
          </select>
        </div>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Inventory</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-4 bg-gray-50 rounded-xl">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Current Stock</label>
            <input
              type="number"
              min="0"
              step="1"
              value={formData.stock}
              onChange={e => update('stock', e.target.value)}
              placeholder="0"
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue bg-white"
            />
            <p className="text-xs text-gray-400 mt-1">Units available to sell</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Low Stock Alert At</label>
            <input
              type="number"
              min="0"
              step="1"
              value={formData.lowStockThreshold}
              onChange={e => update('lowStockThreshold', e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue bg-white"
            />
            <p className="text-xs text-gray-400 mt-1">Show &quot;Low Stock&quot; badge below this</p>
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-gray-700 mb-3">GST & Shipping</h3>
        <div className="p-4 bg-gray-50 rounded-xl space-y-4">
          {taxConfigs && taxConfigs.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Apply Tax Config</label>
              <select
                data-testid="apply-tax-config"
                defaultValue=""
                onChange={e => { applyTaxConfig(e.target.value); e.target.value = ''; }}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue bg-white"
              >
                <option value="">— Pick a preset to copy values —</option>
                {taxConfigs.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.label} — {c.gstRate}% {c.hsnCode ? `(HSN ${c.hsnCode})` : ''}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-400 mt-1">Quickly fill GST rate + HSN from a saved tax config (editable after).</p>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">GST Rate (%)</label>
              <select
                data-testid="gst-rate"
                value={formData.gstRate}
                onChange={e => update('gstRate', e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue bg-white"
              >
                <option value="0">0%</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
                <option value="28">28%</option>
              </select>
              <p className="text-xs text-gray-400 mt-1">Applicable GST rate for India</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">HSN Code</label>
              <input
                type="text"
                data-testid="hsn-code"
                list="common-hsn-codes"
                value={formData.hsnCode}
                onChange={e => update('hsnCode', e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="e.g. 4819 (4, 6, or 8 digits)"
                maxLength={8}
                inputMode="numeric"
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue bg-white font-mono"
              />
              <datalist id="common-hsn-codes">
                {COMMON_HSN_CODES.map(h => (
                  <option key={h.code} value={h.code}>{h.label}</option>
                ))}
              </datalist>
              <p className="text-xs text-gray-400 mt-1">4, 6, or 8 digits. Common codes autocomplete.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Weight (grams)</label>
              <input
                type="number"
                min="1"
                value={formData.weightGrams}
                onChange={e => update('weightGrams', e.target.value)}
                placeholder="500"
                className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue bg-white"
              />
              <p className="text-xs text-gray-400 mt-1">For weight-based shipping calc</p>
            </div>
          </div>
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700">Bulk Pricing Tiers</h3>
          <button onClick={addBulkTier} className="flex items-center gap-1 text-sm text-brand-blue hover:text-blue-700">
            <Plus className="h-4 w-4" /> Add Tier
          </button>
        </div>
        {formData.bulkPricing.length === 0 ? (
          <p className="text-sm text-gray-400 italic">No bulk pricing tiers added yet.</p>
        ) : (
          <div className="space-y-2">
            {formData.bulkPricing.map((tier, i) => (
              <div key={i} className="flex items-center gap-3">
                <input type="number" placeholder="Min qty" value={tier.qty} onChange={e => updateBulkTier(i, 'qty', e.target.value)} className="w-32 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                <span className="text-gray-400 text-sm">units →</span>
                <input type="number" step="0.01" placeholder="Price (₹)" value={tier.price} onChange={e => updateBulkTier(i, 'price', e.target.value)} className="w-32 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
                <span className="text-gray-400 text-sm">/ {formData.unit}</span>
                <button onClick={() => removeBulkTier(i)} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StepImages({ formData, update, addImageUrl, updateImageUrl, removeImageUrl }) {
  const fileInputRef = useRef(null);
  const dragIdx = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');

  function reorderImages(from, to) {
    if (from === to) return;
    const urls = [...formData.imageUrls];
    const [moved] = urls.splice(from, 1);
    urls.splice(to, 0, moved);
    update('imageUrls', urls);
  }

  async function handleFiles(files) {
    if (!files || !files.length) return;
    setUploading(true);
    setUploadError('');
    try {
      const urls = await uploadImages(Array.from(files));
      // Reviewed: filter strips the empty default entry before merging.
      const existing = formData.imageUrls.filter(u => u.trim() !== '');
      update('imageUrls', [...existing, ...urls]);
    } catch (err) {
      setUploadError(err.response?.data?.error || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  }

  const previewUrls = formData.imageUrls.filter(u => u.trim() !== '');

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-gray-900">Product Images</h2>

      {/* Drop zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => !uploading && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
          uploading ? 'cursor-wait border-brand-blue bg-blue-50' :
          dragOver ? 'border-brand-blue bg-blue-50 cursor-copy' :
          'border-gray-300 bg-gray-50 hover:border-brand-blue cursor-pointer'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />
        {uploading ? (
          <>
            <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-600">Uploading & converting to WebP…</p>
          </>
        ) : (
          <>
            <Image className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-600">Drag & drop images here, or click to browse</p>
            <p className="text-xs text-gray-400 mt-1">PNG, JPG, GIF up to 10MB — auto-converted to WebP</p>
          </>
        )}
      </div>

      {uploadError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">{uploadError}</p>
      )}

      {/* Preview grid */}
      {previewUrls.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700">{previewUrls.length} image{previewUrls.length !== 1 ? 's' : ''}</h3>
            <p className="text-xs text-gray-400">Drag to reorder</p>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {formData.imageUrls.map((url, i) =>
              url.trim() ? (
                <div
                  key={i}
                  draggable
                  onDragStart={() => { dragIdx.current = i; }}
                  onDragOver={e => e.preventDefault()}
                  onDrop={() => { reorderImages(dragIdx.current, i); dragIdx.current = null; }}
                  className="relative group aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-100 cursor-grab active:cursor-grabbing"
                >
                  <img src={url} alt="" className="w-full h-full object-cover" onError={e => { e.target.style.opacity = '0.2'; }} />
                  <div className="absolute top-1 left-1 p-0.5 bg-black/30 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <GripVertical className="h-3 w-3" />
                  </div>
                  <button
                    onClick={() => removeImageUrl(i)}
                    className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : null
            )}
          </div>
        </div>
      )}

      {/* URL fallback */}
      <details className="group">
        <summary className="text-sm font-semibold text-gray-500 cursor-pointer hover:text-gray-700 list-none flex items-center gap-1">
          <Plus className="h-3.5 w-3.5" /> Paste image URL instead
        </summary>
        <div className="mt-3 space-y-3">
          <div className="flex justify-end">
            <button onClick={addImageUrl} className="flex items-center gap-1 text-sm text-brand-blue hover:text-blue-700"><Plus className="h-4 w-4" /> Add URL</button>
          </div>
          {formData.imageUrls.map((url, i) => (
            <div key={i} className="flex gap-2">
              <input type="url" placeholder="https://example.com/image.jpg" value={url} onChange={e => updateImageUrl(i, e.target.value)} className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
              {url && <img src={url} alt="" className="w-12 h-12 rounded-lg object-cover border border-gray-200" onError={e => e.target.style.display = 'none'} />}
              {formData.imageUrls.length > 1 && <button onClick={() => removeImageUrl(i)} className="p-2 text-red-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function StepMarketing({ formData, update }) {
  const jsonInvalid =
    formData.customPixelJson.trim() !== '' &&
    (() => { try { JSON.parse(formData.customPixelJson); return false; } catch { return true; } })();

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Marketing & Tracking</h2>
        <p className="text-sm text-gray-500 mt-1">
          Override site-wide pixel IDs for this product. Leave blank to inherit the default from Store Settings &rarr; Marketing.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Meta (Facebook) Pixel ID Override</label>
        <input
          type="text"
          value={formData.metaPixelIdOverride}
          onChange={e => update('metaPixelIdOverride', e.target.value)}
          placeholder="Leave blank to inherit from site settings"
          className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-blue"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">GA4 Measurement ID Override</label>
        <input
          type="text"
          value={formData.gaMeasurementIdOverride}
          onChange={e => update('gaMeasurementIdOverride', e.target.value)}
          placeholder="G-XXXXXXX"
          className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-blue"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">TikTok Pixel ID Override</label>
        <input
          type="text"
          value={formData.tiktokPixelIdOverride}
          onChange={e => update('tiktokPixelIdOverride', e.target.value)}
          placeholder="Leave blank to inherit from site settings"
          className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-blue"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Custom Pixel Config (JSON)</label>
        <textarea
          rows={4}
          value={formData.customPixelJson}
          onChange={e => update('customPixelJson', e.target.value)}
          placeholder='{"customKey": "value"}'
          className={`w-full border rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-blue resize-none ${
            jsonInvalid ? 'border-red-300' : 'border-gray-200'
          }`}
        />
        {jsonInvalid ? (
          <p className="text-xs text-red-500 mt-1">Invalid JSON — fix before continuing.</p>
        ) : (
          <p className="text-xs text-gray-400 mt-1">Optional. Advanced — store arbitrary pixel configs that a custom integration reads.</p>
        )}
      </div>
    </div>
  );
}

function StepSEO({ formData, update }) {
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-gray-900">SEO Settings</h2>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">SEO Title *</label>
        <input type="text" value={formData.seoTitle} onChange={e => update('seoTitle', e.target.value)} placeholder="Optimized title for search engines" className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
        <p className="text-xs text-gray-400 mt-1">{formData.seoTitle.length}/60 chars recommended</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Meta Description</label>
        <textarea value={formData.metaDescription} onChange={e => update('metaDescription', e.target.value)} rows={3} placeholder="Brief description for search result snippets..." className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue resize-none" />
        <p className="text-xs text-gray-400 mt-1">{formData.metaDescription.length}/160 chars recommended</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">URL Slug</label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-400 bg-gray-50 border border-r-0 border-gray-200 rounded-l-xl px-3 py-2.5">/product/</span>
          <input type="text" value={formData.slug} onChange={e => update('slug', e.target.value)} className="flex-1 border border-gray-200 rounded-r-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">Keywords</label>
        <input type="text" value={formData.keywords} onChange={e => update('keywords', e.target.value)} placeholder="corrugated box, shipping box, bulk packaging..." className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue" />
        <p className="text-xs text-gray-400 mt-1">Separate keywords with commas</p>
      </div>
    </div>
  );
}

