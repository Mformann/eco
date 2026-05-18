import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, Edit2, Trash2, Settings, Palette, X, Save, Check, Upload, Film, Image } from 'lucide-react';
import {
  getStoreSettings, updateStoreSettings,
  getTaxConfigs, createTaxConfig, updateTaxConfig, deleteTaxConfig,
  getShippingConfigs, createShippingConfig, updateShippingConfig, deleteShippingConfig,
} from '../../api/settings.js';
import client from '../../api/client.js';
import usePageTitle from '../../hooks/usePageTitle';
import Modal from '../../components/ui/Modal';
import ImageUploader from '../../components/admin/ImageUploader';
import { luminance } from '../../context/ThemeContext.jsx';

// State name → canonical 2-digit GST state code (mirrors backend lib/gst.js).
// Used to auto-fill `sellerStateCode` when admin picks a state from the dropdown.
const INDIA_STATE_CODES = {
  'Andhra Pradesh': '37', 'Arunachal Pradesh': '12', 'Assam': '18', 'Bihar': '10',
  'Chhattisgarh': '22', 'Goa': '30', 'Gujarat': '24', 'Haryana': '06',
  'Himachal Pradesh': '02', 'Jharkhand': '20', 'Karnataka': '29', 'Kerala': '32',
  'Madhya Pradesh': '23', 'Maharashtra': '27', 'Manipur': '14', 'Meghalaya': '17',
  'Mizoram': '15', 'Nagaland': '13', 'Odisha': '21', 'Punjab': '03',
  'Rajasthan': '08', 'Sikkim': '11', 'Tamil Nadu': '33', 'Telangana': '36',
  'Tripura': '16', 'Uttar Pradesh': '09', 'Uttarakhand': '05', 'West Bengal': '19',
  'Andaman and Nicobar Islands': '35', 'Chandigarh': '04',
  'Dadra and Nagar Haveli and Daman and Diu': '26', 'Jammu and Kashmir': '01',
  'Ladakh': '38', 'Lakshadweep': '31', 'Delhi': '07', 'Puducherry': '34',
};
const INDIA_STATES = Object.keys(INDIA_STATE_CODES).sort();

const GST_RATES = [0, 5, 12, 18, 28];

export default function SettingsModule() {
  usePageTitle('Settings');
  const [tab, setTab] = useState('store'); // store, tax, shipping, pages
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Store settings
  const [storeSettings, setStoreSettings] = useState({});
  const [storeSaving, setStoreSaving] = useState(false);

  // Tax configs
  const [taxConfigs, setTaxConfigs] = useState([]);
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [editingTaxId, setEditingTaxId] = useState(null);
  const [taxForm, setTaxForm] = useState({ label: '', gstRate: 18, hsnCode: '', isDefault: false });
  const [taxSaving, setTaxSaving] = useState(false);

  // Page content arrays (parsed from JSON strings in storeSettings)
  const [aboutStats, setAboutStats] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [faqItems, setFaqItems] = useState([]);
  // Business hours schedule (JSON array of { day, open, close, closed })
  const [schedule, setSchedule] = useState([
    { day: 'mon', open: '09:00', close: '18:00', closed: false },
    { day: 'tue', open: '09:00', close: '18:00', closed: false },
    { day: 'wed', open: '09:00', close: '18:00', closed: false },
    { day: 'thu', open: '09:00', close: '18:00', closed: false },
    { day: 'fri', open: '09:00', close: '18:00', closed: false },
    { day: 'sat', open: '10:00', close: '14:00', closed: false },
    { day: 'sun', open: '10:00', close: '14:00', closed: true  },
  ]);
  const [statsModal, setStatsModal] = useState(false);
  const [editingStatIdx, setEditingStatIdx] = useState(null);
  const [statForm, setStatForm] = useState({ label: '', value: '' });
  const [teamModal, setTeamModal] = useState(false);
  const [editingTeamIdx, setEditingTeamIdx] = useState(null);
  const [teamForm, setTeamForm] = useState({ name: '', title: '', initials: '', bio: '' });
  const [faqModal, setFaqModal] = useState(false);
  const [editingFaqIdx, setEditingFaqIdx] = useState(null);
  const [faqForm, setFaqForm] = useState({ question: '', answer: '' });

  // Feature highlights (home page)
  const [featureHighlights, setFeatureHighlights] = useState([]);
  const [highlightModal, setHighlightModal] = useState(false);
  const [editingHighlightIdx, setEditingHighlightIdx] = useState(null);
  const [highlightForm, setHighlightForm] = useState({ icon: 'Package', title: '', desc: '' });
  const heroFileRef = useRef(null);
  const [heroUploading, setHeroUploading] = useState(false);

  // Shipping configs
  const [shippingConfigs, setShippingConfigs] = useState([]);
  const [shippingModalOpen, setShippingModalOpen] = useState(false);
  const [editingShippingId, setEditingShippingId] = useState(null);
  const [shippingForm, setShippingForm] = useState({ label: '', type: 'flat', flatRate: 0, perSlabRate: 0, freeThreshold: 0, isActive: true });
  const [shippingSaving, setShippingSaving] = useState(false);

  // Theme
  const DEFAULT_PRESETS = [
    { name: 'Classic Blue', primary: '#1E3A8A', accent: '#F97316', patternType: 'solid', gradientFrom: '', gradientTo: '', accentGradientFrom: '', accentGradientTo: '' },
    { name: 'Ocean Teal', primary: '#0E7490', accent: '#F59E0B', patternType: 'solid', gradientFrom: '', gradientTo: '', accentGradientFrom: '', accentGradientTo: '' },
    { name: 'Forest Green', primary: '#166534', accent: '#EA580C', patternType: 'solid', gradientFrom: '', gradientTo: '', accentGradientFrom: '', accentGradientTo: '' },
    { name: 'Royal Purple', primary: '#6B21A8', accent: '#EC4899', patternType: 'solid', gradientFrom: '', gradientTo: '', accentGradientFrom: '', accentGradientTo: '' },
    { name: 'Midnight', primary: '#1E293B', accent: '#3B82F6', patternType: 'gradient', gradientFrom: '#1E293B', gradientTo: '#0F172A', accentGradientFrom: '#3B82F6', accentGradientTo: '#2563EB' },
  ];
  const [themeForm, setThemeForm] = useState({ primary: '#1E3A8A', accent: '#F97316', patternType: 'solid', gradientFrom: '', gradientTo: '', accentGradientFrom: '', accentGradientTo: '', textColor: '#111827', headingColor: '#111827', fontScale: 'medium', fontFamily: 'Inter' });
  const [themePresets, setThemePresets] = useState([]);
  const [themeSaving, setThemeSaving] = useState(false);
  const [presetNameModal, setPresetNameModal] = useState(false);
  const [presetName, setPresetName] = useState('');

  const fetchData = useCallback(async () => {
    try {
      const [store, taxes, shipping] = await Promise.all([
        getStoreSettings(),
        getTaxConfigs(),
        getShippingConfigs(),
      ]);
      setStoreSettings(store);
      setAboutStats(JSON.parse(store.aboutStats || '[]'));
      setTeamMembers(JSON.parse(store.teamMembers || '[]'));
      setFaqItems(JSON.parse(store.faqItems || '[]'));
      setFeatureHighlights(JSON.parse(store.featureHighlights || '[]'));
      // Schedule — only override defaults if one is stored; merge by day so
      // upgrades that add new days don't wipe existing selections.
      const storedSched = (() => { try { return JSON.parse(store.businessHoursSchedule || '[]'); } catch { return []; } })();
      if (Array.isArray(storedSched) && storedSched.length > 0) {
        setSchedule(prev => prev.map(d => storedSched.find(s => s.day === d.day) || d));
      }
      setThemeForm({
        primary: store.themePrimary || '#1E3A8A',
        accent: store.themeAccent || '#F97316',
        patternType: store.themePatternType || 'solid',
        gradientFrom: store.themeGradientFrom || '',
        gradientTo: store.themeGradientTo || '',
        accentGradientFrom: store.themeAccentGradientFrom || '',
        accentGradientTo: store.themeAccentGradientTo || '',
        textColor: store.themeTextColor || '#111827',
        headingColor: store.themeHeadingColor || '#111827',
        fontScale: store.themeFontScale || 'medium',
        fontFamily: store.themeFontFamily || 'Inter',
      });
      setThemePresets(JSON.parse(store.themePresets || '[]'));
      setTaxConfigs(taxes);
      setShippingConfigs(shipping);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Store settings handlers
  function updateStore(field, value) {
    setStoreSettings(prev => {
      // Auto-fill sellerStateCode when sellerState changes, unless the admin has
      // typed a custom non-canonical code (respect manual overrides).
      if (field === 'sellerState') {
        const canonicalOld = INDIA_STATE_CODES[prev.sellerState] || '';
        const canonicalNew = INDIA_STATE_CODES[value] || '';
        const shouldAutoFill = !prev.sellerStateCode || prev.sellerStateCode === canonicalOld;
        if (shouldAutoFill && canonicalNew) {
          return { ...prev, sellerState: value, sellerStateCode: canonicalNew };
        }
      }
      return { ...prev, [field]: value };
    });
  }

  async function handleSaveStore() {
    setStoreSaving(true);
    setError('');
    try {
      await updateStoreSettings({
        ...storeSettings,
        aboutStats: JSON.stringify(aboutStats),
        teamMembers: JSON.stringify(teamMembers),
        faqItems: JSON.stringify(faqItems),
        featureHighlights: JSON.stringify(featureHighlights),
        businessHoursSchedule: JSON.stringify(schedule),
        // Always send the live theme values so saving the Branding/Store tab
        // never clobbers the admin's chosen theme with stale-on-mount values.
        themePrimary: themeForm.primary,
        themeAccent: themeForm.accent,
        themePatternType: themeForm.patternType,
        themeGradientFrom: themeForm.gradientFrom,
        themeGradientTo: themeForm.gradientTo,
        themeAccentGradientFrom: themeForm.accentGradientFrom,
        themeAccentGradientTo: themeForm.accentGradientTo,
        themeTextColor: themeForm.textColor,
        themeHeadingColor: themeForm.headingColor,
        themeFontScale: themeForm.fontScale,
        themeFontFamily: themeForm.fontFamily,
        themePresets: JSON.stringify(themePresets),
      });
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save store settings');
    } finally {
      setStoreSaving(false);
    }
  }

  // ── Stats handlers ────────────────────────────────────────────────────────
  function openAddStat() { setEditingStatIdx(null); setStatForm({ label: '', value: '' }); setStatsModal(true); }
  function openEditStat(idx) { setEditingStatIdx(idx); setStatForm({ ...aboutStats[idx] }); setStatsModal(true); }
  function handleSaveStat() {
    if (!statForm.label || !statForm.value) return;
    if (editingStatIdx !== null) {
      setAboutStats(prev => prev.map((s, i) => i === editingStatIdx ? statForm : s));
    } else {
      setAboutStats(prev => [...prev, statForm]);
    }
    setStatsModal(false);
  }
  function handleDeleteStat(idx) { setAboutStats(prev => prev.filter((_, i) => i !== idx)); }

  // ── Team handlers ─────────────────────────────────────────────────────────
  function openAddTeam() { setEditingTeamIdx(null); setTeamForm({ name: '', title: '', initials: '', bio: '' }); setTeamModal(true); }
  function openEditTeam(idx) { setEditingTeamIdx(idx); setTeamForm({ ...teamMembers[idx] }); setTeamModal(true); }
  function handleSaveTeam() {
    if (!teamForm.name) return;
    if (editingTeamIdx !== null) {
      setTeamMembers(prev => prev.map((m, i) => i === editingTeamIdx ? teamForm : m));
    } else {
      setTeamMembers(prev => [...prev, teamForm]);
    }
    setTeamModal(false);
  }
  function handleDeleteTeam(idx) { setTeamMembers(prev => prev.filter((_, i) => i !== idx)); }

  // ── FAQ handlers ──────────────────────────────────────────────────────────
  function openAddFaq() { setEditingFaqIdx(null); setFaqForm({ question: '', answer: '' }); setFaqModal(true); }
  function openEditFaq(idx) { setEditingFaqIdx(idx); setFaqForm({ ...faqItems[idx] }); setFaqModal(true); }
  function handleSaveFaq() {
    if (!faqForm.question || !faqForm.answer) return;
    if (editingFaqIdx !== null) {
      setFaqItems(prev => prev.map((f, i) => i === editingFaqIdx ? faqForm : f));
    } else {
      setFaqItems(prev => [...prev, faqForm]);
    }
    setFaqModal(false);
  }
  function handleDeleteFaq(idx) { setFaqItems(prev => prev.filter((_, i) => i !== idx)); }

  // ── Highlight handlers ────────────────────────────────────────────────────
  function openAddHighlight() { setEditingHighlightIdx(null); setHighlightForm({ icon: 'Package', title: '', desc: '' }); setHighlightModal(true); }
  function openEditHighlight(idx) { setEditingHighlightIdx(idx); setHighlightForm({ ...featureHighlights[idx] }); setHighlightModal(true); }
  function handleSaveHighlight() {
    if (!highlightForm.title) return;
    if (editingHighlightIdx !== null) {
      setFeatureHighlights(prev => prev.map((h, i) => i === editingHighlightIdx ? highlightForm : h));
    } else {
      setFeatureHighlights(prev => [...prev, highlightForm]);
    }
    setHighlightModal(false);
  }
  function handleDeleteHighlight(idx) { setFeatureHighlights(prev => prev.filter((_, i) => i !== idx)); }

  // ── Hero media upload ─────────────────────────────────────────────────────
  async function handleHeroMediaUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setHeroUploading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('images', file);
      const { data } = await client.post('/upload', form);
      const url = data.urls[0];
      const isVideo = file.type.startsWith('video/');
      updateStore('heroMediaUrl', url);
      updateStore('heroMediaType', isVideo ? 'video' : 'image');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to upload media');
    } finally {
      setHeroUploading(false);
      if (heroFileRef.current) heroFileRef.current.value = '';
    }
  }

  // Tax config handlers
  function openAddTax() {
    setEditingTaxId(null);
    setTaxForm({ label: '', gstRate: 18, hsnCode: '', isDefault: false });
    setTaxModalOpen(true);
  }

  function openEditTax(config) {
    setEditingTaxId(config.id);
    setTaxForm({ label: config.label, gstRate: config.gstRate, hsnCode: config.hsnCode, isDefault: config.isDefault });
    setTaxModalOpen(true);
  }

  function updateTaxForm(field, value) {
    setTaxForm(prev => ({ ...prev, [field]: value }));
  }

  async function handleSaveTax() {
    if (!taxForm.label) {
      setError('Label is required');
      return;
    }
    setTaxSaving(true);
    setError('');
    try {
      if (editingTaxId) {
        await updateTaxConfig(editingTaxId, taxForm);
      } else {
        await createTaxConfig(taxForm);
      }
      setTaxModalOpen(false);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save tax config');
    } finally {
      setTaxSaving(false);
    }
  }

  async function handleDeleteTax(id) {
    setError('');
    try {
      await deleteTaxConfig(id);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete tax config');
    }
  }

  // Shipping config handlers
  function openAddShipping() {
    setEditingShippingId(null);
    setShippingForm({ label: '', type: 'flat', flatRate: 0, perSlabRate: 0, freeThreshold: 0, isActive: true });
    setShippingModalOpen(true);
  }

  function openEditShipping(config) {
    setEditingShippingId(config.id);
    setShippingForm({ label: config.label, type: config.type, flatRate: config.flatRate, perSlabRate: config.perSlabRate, freeThreshold: config.freeThreshold, isActive: config.isActive });
    setShippingModalOpen(true);
  }

  function updateShippingForm(field, value) {
    setShippingForm(prev => ({ ...prev, [field]: value }));
  }

  async function handleSaveShipping() {
    if (!shippingForm.label) {
      setError('Label is required');
      return;
    }
    setShippingSaving(true);
    setError('');
    try {
      if (editingShippingId) {
        await updateShippingConfig(editingShippingId, shippingForm);
      } else {
        await createShippingConfig(shippingForm);
      }
      setShippingModalOpen(false);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save shipping config');
    } finally {
      setShippingSaving(false);
    }
  }

  async function handleDeleteShipping(id) {
    setError('');
    try {
      await deleteShippingConfig(id);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete shipping config');
    }
  }

  // Theme handlers
  function updateTheme(field, value) {
    setThemeForm(prev => ({ ...prev, [field]: value }));
  }

  async function handleSaveTheme() {
    setThemeSaving(true);
    setError('');
    const themePayload = {
      themePrimary: themeForm.primary,
      themeAccent: themeForm.accent,
      themePatternType: themeForm.patternType,
      themeGradientFrom: themeForm.gradientFrom,
      themeGradientTo: themeForm.gradientTo,
      themeAccentGradientFrom: themeForm.accentGradientFrom,
      themeAccentGradientTo: themeForm.accentGradientTo,
      themeTextColor: themeForm.textColor,
      themeHeadingColor: themeForm.headingColor,
      themeFontScale: themeForm.fontScale,
      themeFontFamily: themeForm.fontFamily,
      themePresets: JSON.stringify(themePresets),
    };
    try {
      await updateStoreSettings({
        ...storeSettings,
        aboutStats: JSON.stringify(aboutStats),
        teamMembers: JSON.stringify(teamMembers),
        faqItems: JSON.stringify(faqItems),
        featureHighlights: JSON.stringify(featureHighlights),
        ...themePayload,
      });
      // Sync the saved theme fields back into storeSettings so that a
      // subsequent "Save Branding" / "Save Store" doesn't overwrite them
      // with the stale values that were loaded at mount time.
      setStoreSettings(prev => ({ ...prev, ...themePayload }));
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save theme');
    } finally {
      setThemeSaving(false);
    }
  }

  function loadPreset(preset) {
    setThemeForm({
      primary: preset.primary,
      accent: preset.accent,
      patternType: preset.patternType,
      gradientFrom: preset.gradientFrom || '',
      gradientTo: preset.gradientTo || '',
      accentGradientFrom: preset.accentGradientFrom || '',
      accentGradientTo: preset.accentGradientTo || '',
      textColor: preset.textColor || '#111827',
      headingColor: preset.headingColor || '#111827',
      fontScale: preset.fontScale || 'medium',
      fontFamily: preset.fontFamily || 'Inter',
    });
  }

  function handleSavePreset() {
    if (!presetName.trim()) return;
    setThemePresets(prev => [...prev, { name: presetName.trim(), ...themeForm }]);
    setPresetNameModal(false);
    setPresetName('');
  }

  function handleDeletePreset(idx) {
    setThemePresets(prev => prev.filter((_, i) => i !== idx));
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
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-gray-500 text-sm mt-1">Manage store, tax, and shipping configuration</p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-200 overflow-x-auto">
        {[
          { key: 'store', label: 'Store Info' },
          { key: 'theme', label: 'Theme' },
          { key: 'tax', label: 'Tax Rates' },
          { key: 'shipping', label: 'Shipping' },
          { key: 'pages', label: 'Page Content' },
          { key: 'marketing', label: 'Marketing' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-3 font-medium text-sm border-b-2 transition-colors ${
              tab === t.key
                ? 'border-brand-blue text-brand-blue'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Store Info Tab */}
      {tab === 'store' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-2xl">
          <div className="space-y-4">
            <div className="pb-4 border-b">
              <h3 className="font-semibold text-gray-900 mb-3">Branding</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ImageUploader value={storeSettings.logo || ''} onChange={(url) => updateStore('logo', url)} label="Logo" />
                <ImageUploader value={storeSettings.favicon || ''} onChange={(url) => updateStore('favicon', url)} label="Favicon" />
              </div>
              <div className="mt-4">
                <ImageUploader value={storeSettings.heroImage || ''} onChange={(url) => updateStore('heroImage', url)} label="Hero Image" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company Name</label>
                <input type="text" value={storeSettings.companyName || ''} onChange={e => updateStore('companyName', e.target.value)} placeholder="Your Company" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">GSTIN</label>
                <input type="text" value={storeSettings.gstin || ''} onChange={e => updateStore('gstin', e.target.value.toUpperCase())} placeholder="29AABCU9603R1ZX" maxLength={15} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Seller State</label>
                <select value={storeSettings.sellerState || ''} onChange={e => updateStore('sellerState', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                  <option value="">Select state</option>
                  {INDIA_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">State Code</label>
                <input type="text" value={storeSettings.sellerStateCode || ''} onChange={e => updateStore('sellerStateCode', e.target.value)} placeholder="27" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Address Line 1</label>
              <input type="text" value={storeSettings.addressLine1 || ''} onChange={e => updateStore('addressLine1', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Address Line 2</label>
              <input type="text" value={storeSettings.addressLine2 || ''} onChange={e => updateStore('addressLine2', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                <input type="text" value={storeSettings.city || ''} onChange={e => updateStore('city', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                <input type="text" value={storeSettings.state || ''} onChange={e => updateStore('state', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Pincode</label>
                <input type="text" value={storeSettings.pincode || ''} onChange={e => updateStore('pincode', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input type="text" value={storeSettings.phone || ''} onChange={e => updateStore('phone', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input type="email" value={storeSettings.email || ''} onChange={e => updateStore('email', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
              <input type="text" value={storeSettings.website || ''} onChange={e => updateStore('website', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>

            <div className="pt-4 border-t">
              <h3 className="font-medium text-gray-900 mb-4">Bank Details</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name</label>
                  <input type="text" value={storeSettings.bankName || ''} onChange={e => updateStore('bankName', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
                  <input type="text" value={storeSettings.bankAccount || ''} onChange={e => updateStore('bankAccount', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1 mt-4">IFSC Code</label>
                <input type="text" value={storeSettings.bankIfsc || ''} onChange={e => updateStore('bankIfsc', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            </div>

            {/* Loyalty Program */}
            <div className="border-t pt-6 mt-6">
              <h3 className="font-semibold text-gray-900 mb-3">Loyalty Program</h3>
              <label className="flex items-start gap-3 mb-4">
                <input
                  type="checkbox"
                  checked={!!storeSettings.loyaltyEnabled}
                  onChange={e => updateStore('loyaltyEnabled', e.target.checked)}
                  data-testid="settings-loyalty-enabled"
                  className="mt-1 h-4 w-4 rounded"
                />
                <div>
                  <p className="text-sm font-medium text-gray-900">Enable loyalty points</p>
                  <p className="text-xs text-gray-500 mt-0.5">Customers earn points on paid orders and can convert them to wallet credit.</p>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Points per ₹1 earned</label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={storeSettings.loyaltyPointsPerRupee ?? 1}
                    onChange={e => updateStore('loyaltyPointsPerRupee', parseFloat(e.target.value) || 0)}
                    data-testid="settings-loyalty-points-per-rupee"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">e.g. 1 = 1 point per ₹1 of subtotal</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Redeem rate (pts per ₹1)</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={storeSettings.loyaltyRedeemRate ?? 10}
                    onChange={e => updateStore('loyaltyRedeemRate', parseFloat(e.target.value) || 1)}
                    data-testid="settings-loyalty-redeem-rate"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">e.g. 10 = 10 points → ₹1</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Minimum to redeem</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={storeSettings.loyaltyMinRedeem ?? 100}
                    onChange={e => updateStore('loyaltyMinRedeem', parseInt(e.target.value, 10) || 1)}
                    data-testid="settings-loyalty-min-redeem"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Points required before conversion is allowed</p>
                </div>
              </div>
            </div>

            {/* B2B New-Product Digest */}
            <div className="border-t pt-6 mt-6">
              <h3 className="font-semibold text-gray-900 mb-3">B2B New-Product Digest</h3>
              <label className="flex items-start gap-3 mb-4">
                <input
                  type="checkbox"
                  checked={storeSettings.digestEnabled !== false}
                  onChange={e => updateStore('digestEnabled', e.target.checked)}
                  className="mt-1 h-4 w-4 rounded"
                />
                <div>
                  <p className="text-sm font-medium text-gray-900">Enable daily digest emails</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    B2B customers with email notifications enabled will receive a daily summary of new products.
                  </p>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Send time (hour, local)</label>
                  <select
                    value={Number.isInteger(storeSettings.digestHourLocal) ? storeSettings.digestHourLocal : 9}
                    onChange={e => updateStore('digestHourLocal', parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  >
                    {Array.from({ length: 24 }).map((_, h) => (
                      <option key={h} value={h}>{h.toString().padStart(2, '0')}:00</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-400 mt-1">Emails go out at the top of this hour in the timezone below.</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Timezone (IANA)</label>
                  <input
                    type="text"
                    value={storeSettings.digestTimezone || 'Asia/Kolkata'}
                    onChange={e => updateStore('digestTimezone', e.target.value)}
                    placeholder="Asia/Kolkata"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Examples: <code>Asia/Kolkata</code>, <code>UTC</code>, <code>America/New_York</code>
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button onClick={handleSaveStore} disabled={storeSaving} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50">
                {storeSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Theme Tab */}
      {tab === 'theme' && (
        <div className="space-y-6 max-w-3xl">
          {/* Pattern Type */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2"><Palette className="h-5 w-5" /> Pattern Type</h3>
            <div className="flex gap-4">
              {['solid', 'gradient'].map(type => (
                <label key={type} className={`flex items-center gap-2 px-4 py-3 border rounded-xl cursor-pointer transition-colors ${themeForm.patternType === type ? 'border-brand-blue bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                  <input type="radio" name="patternType" value={type} checked={themeForm.patternType === type} onChange={() => updateTheme('patternType', type)} className="accent-brand-blue" />
                  <span className="text-sm font-medium capitalize">{type}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Color Pickers */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Colors</h3>
            <div className="grid grid-cols-2 gap-6">
              {/* Primary */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Primary Color</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={themeForm.primary} onChange={e => updateTheme('primary', e.target.value)} className="w-12 h-10 rounded-lg border border-gray-200 cursor-pointer" />
                  <input type="text" value={themeForm.primary} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('primary', e.target.value); }} className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" maxLength={7} />
                </div>
              </div>
              {/* Accent */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Accent Color</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={themeForm.accent} onChange={e => updateTheme('accent', e.target.value)} className="w-12 h-10 rounded-lg border border-gray-200 cursor-pointer" />
                  <input type="text" value={themeForm.accent} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('accent', e.target.value); }} className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" maxLength={7} />
                </div>
              </div>
            </div>

            {/* Typography */}
            <div className="mt-6 pt-6 border-t border-gray-100">
              <h4 className="text-sm font-medium text-gray-700 mb-4">Typography</h4>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Text Color</label>
                  <div className="flex items-center gap-3">
                    <input type="color" value={themeForm.textColor} onChange={e => updateTheme('textColor', e.target.value)} className="w-12 h-10 rounded-lg border border-gray-200 cursor-pointer" />
                    <input type="text" value={themeForm.textColor} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('textColor', e.target.value); }} className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" maxLength={7} />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Heading Color</label>
                  <div className="flex items-center gap-3">
                    <input type="color" value={themeForm.headingColor} onChange={e => updateTheme('headingColor', e.target.value)} className="w-12 h-10 rounded-lg border border-gray-200 cursor-pointer" />
                    <input type="text" value={themeForm.headingColor} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('headingColor', e.target.value); }} className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" maxLength={7} />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Font Size</label>
                  <select value={themeForm.fontScale} onChange={e => updateTheme('fontScale', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Font Family</label>
                  <select value={themeForm.fontFamily} onChange={e => updateTheme('fontFamily', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                    <option value="Inter">Inter</option>
                    <option value="Poppins">Poppins</option>
                    <option value="Roboto">Roboto</option>
                    <option value="Open Sans">Open Sans</option>
                    <option value="Lato">Lato</option>
                    <option value="System">System</option>
                  </select>
                </div>
              </div>
              {luminance(themeForm.textColor) > 0.7 && (
                <p className="mt-3 text-xs text-amber-600">Warning: text color is very light and may have poor contrast on white backgrounds.</p>
              )}
            </div>

            {/* Gradient Pickers */}
            {themeForm.patternType === 'gradient' && (
              <div className="mt-6 pt-6 border-t border-gray-100">
                <h4 className="text-sm font-medium text-gray-700 mb-4">Gradient Stops</h4>
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <p className="text-xs text-gray-500 font-medium">Primary Gradient</p>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">From</label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={themeForm.gradientFrom || themeForm.primary} onChange={e => updateTheme('gradientFrom', e.target.value)} className="w-10 h-8 rounded border border-gray-200 cursor-pointer" />
                        <input type="text" value={themeForm.gradientFrom || themeForm.primary} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('gradientFrom', e.target.value); }} className="flex-1 px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-mono" maxLength={7} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">To</label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={themeForm.gradientTo || themeForm.primary} onChange={e => updateTheme('gradientTo', e.target.value)} className="w-10 h-8 rounded border border-gray-200 cursor-pointer" />
                        <input type="text" value={themeForm.gradientTo || themeForm.primary} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('gradientTo', e.target.value); }} className="flex-1 px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-mono" maxLength={7} />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <p className="text-xs text-gray-500 font-medium">Accent Gradient</p>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">From</label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={themeForm.accentGradientFrom || themeForm.accent} onChange={e => updateTheme('accentGradientFrom', e.target.value)} className="w-10 h-8 rounded border border-gray-200 cursor-pointer" />
                        <input type="text" value={themeForm.accentGradientFrom || themeForm.accent} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('accentGradientFrom', e.target.value); }} className="flex-1 px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-mono" maxLength={7} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">To</label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={themeForm.accentGradientTo || themeForm.accent} onChange={e => updateTheme('accentGradientTo', e.target.value)} className="w-10 h-8 rounded border border-gray-200 cursor-pointer" />
                        <input type="text" value={themeForm.accentGradientTo || themeForm.accent} onChange={e => { if (/^#[0-9A-Fa-f]{0,6}$/.test(e.target.value)) updateTheme('accentGradientTo', e.target.value); }} className="flex-1 px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-mono" maxLength={7} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Preview */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Live Preview</h3>
            <div className="rounded-xl border border-gray-200 overflow-hidden">
              {/* Preview Navbar */}
              <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded" style={{ background: themeForm.accent }} />
                  <span className="font-bold text-sm" style={{ color: themeForm.primary }}>Pack<span style={{ color: themeForm.accent }}>Catalog</span></span>
                </div>
                <div className="flex gap-2">
                  <span className="text-xs px-2 py-1 rounded" style={{ color: themeForm.primary }}>Products</span>
                  <span className="text-xs px-2 py-1 rounded text-white" style={{ background: themeForm.primary }}>Cart</span>
                </div>
              </div>
              {/* Preview Hero */}
              <div
                className="px-6 py-8 text-white text-center"
                style={{
                  background: themeForm.patternType === 'gradient'
                    ? `linear-gradient(to bottom right, ${themeForm.gradientFrom || themeForm.primary}, ${themeForm.gradientTo || themeForm.primary})`
                    : themeForm.primary,
                }}
              >
                <p className="text-sm font-bold mb-2">Premium Packaging Solutions</p>
                <p className="text-xs opacity-80 mb-3">Discover quality products for your business</p>
                <span className="inline-block px-4 py-1.5 text-xs font-semibold rounded-lg text-white" style={{ background: themeForm.accent }}>Shop Now</span>
              </div>
              {/* Preview CTA Banner */}
              <div
                className="px-6 py-4 text-white text-center text-sm"
                style={{
                  background: themeForm.patternType === 'gradient'
                    ? `linear-gradient(to right, ${themeForm.accentGradientFrom || themeForm.accent}, ${themeForm.accentGradientTo || themeForm.accent})`
                    : themeForm.accent,
                }}
              >
                Bulk orders? Get special pricing
              </div>
              {/* Preview Footer */}
              <div
                className="px-6 py-4 text-white"
                style={{
                  background: themeForm.patternType === 'gradient'
                    ? `linear-gradient(to bottom right, ${themeForm.gradientFrom || themeForm.primary}, ${themeForm.gradientTo || themeForm.primary})`
                    : themeForm.primary,
                }}
              >
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold">Pack<span style={{ color: themeForm.accent }}>Catalog</span></span>
                  <div className="flex gap-2">
                    <div className="w-4 h-4 rounded-full bg-white/20" />
                    <div className="w-4 h-4 rounded-full bg-white/20" />
                    <div className="w-4 h-4 rounded-full bg-white/20" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Presets */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">Presets</h3>
              <button onClick={() => { setPresetName(''); setPresetNameModal(true); }} className="flex items-center gap-1.5 text-xs text-brand-blue hover:underline font-medium">
                <Plus className="h-3.5 w-3.5" /> Save Current
              </button>
            </div>

            <div className="mb-4">
              <p className="text-xs text-gray-500 mb-2">Built-in</p>
              <div className="flex flex-wrap gap-2">
                {DEFAULT_PRESETS.map((p, i) => (
                  <button key={i} onClick={() => loadPreset(p)} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors text-sm">
                    <div className="flex -space-x-1">
                      <div className="w-4 h-4 rounded-full border border-white" style={{ background: p.primary }} />
                      <div className="w-4 h-4 rounded-full border border-white" style={{ background: p.accent }} />
                    </div>
                    <span className="text-gray-700">{p.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {themePresets.length > 0 && (
              <div>
                <p className="text-xs text-gray-500 mb-2">Custom</p>
                <div className="flex flex-wrap gap-2">
                  {themePresets.map((p, i) => (
                    <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm group">
                      <button onClick={() => loadPreset(p)} className="flex items-center gap-2 hover:opacity-80">
                        <div className="flex -space-x-1">
                          <div className="w-4 h-4 rounded-full border border-white" style={{ background: p.primary }} />
                          <div className="w-4 h-4 rounded-full border border-white" style={{ background: p.accent }} />
                        </div>
                        <span className="text-gray-700">{p.name}</span>
                      </button>
                      <button onClick={() => handleDeletePreset(i)} className="p-0.5 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Save */}
          <div className="flex justify-end">
            <button onClick={handleSaveTheme} disabled={themeSaving} className="flex items-center gap-2 px-5 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 disabled:opacity-50">
              <Save className="h-4 w-4" />
              {themeSaving ? 'Saving...' : 'Save Theme'}
            </button>
          </div>
        </div>
      )}

      {/* Tax Rates Tab */}
      {tab === 'tax' && (
        <div>
          <div className="mb-4 flex justify-end">
            <button onClick={openAddTax} className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800">
              <Plus className="h-4 w-4" /> New Rate
            </button>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Label</th>
                  <th className="text-left px-5 py-3 font-medium text-gray-500">GST Rate</th>
                  <th className="text-left px-5 py-3 font-medium text-gray-500">HSN Code</th>
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Default</th>
                  <th className="text-center px-5 py-3 font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {taxConfigs.map(config => (
                  <tr key={config.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-5 py-3">{config.label}</td>
                    <td className="px-5 py-3">{config.gstRate}%</td>
                    <td className="px-5 py-3">{config.hsnCode || '-'}</td>
                    <td className="px-5 py-3">{config.isDefault ? <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">Yes</span> : '-'}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => openEditTax(config)} className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg">
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleDeleteTax(config.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {taxConfigs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-gray-400">
                      No tax rates configured yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Shipping Tab */}
      {tab === 'shipping' && (
        <div>
          <div className="mb-4 flex justify-end">
            <button onClick={openAddShipping} className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800">
              <Plus className="h-4 w-4" /> New Config
            </button>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Label</th>
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Type</th>
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Rate</th>
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Free Threshold</th>
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Active</th>
                  <th className="text-center px-5 py-3 font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shippingConfigs.map(config => (
                  <tr key={config.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-5 py-3">{config.label}</td>
                    <td className="px-5 py-3 capitalize">{config.type}</td>
                    <td className="px-5 py-3">₹{config.type === 'flat' ? config.flatRate : `${config.perSlabRate}/500g`}</td>
                    <td className="px-5 py-3">{config.freeThreshold > 0 ? `₹${config.freeThreshold}` : 'Disabled'}</td>
                    <td className="px-5 py-3">{config.isActive ? <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded">Yes</span> : <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">No</span>}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => openEditShipping(config)} className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg">
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button onClick={() => handleDeleteShipping(config.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {shippingConfigs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-gray-400">
                      No shipping configs yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Page Content Tab */}
      {tab === 'pages' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-3xl space-y-8">

          {/* Home Page */}
          <div>
            <h3 className="font-semibold text-gray-900 mb-4">Home Page — Hero</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Badge Text</label>
                <input type="text" value={storeSettings.heroBadge || ''} onChange={e => updateStore('heroBadge', e.target.value)} placeholder="B2B Packaging Solutions" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Heading</label>
                <input type="text" value={storeSettings.heroTitle || ''} onChange={e => updateStore('heroTitle', e.target.value)} placeholder="Premium Packaging Solutions for Your Business" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subtitle</label>
                <textarea rows={3} value={storeSettings.heroSubtitle || ''} onChange={e => updateStore('heroSubtitle', e.target.value)} placeholder="Streamline your supply chain with our comprehensive catalog..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              </div>

              {/* Hero media */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Hero Media (image or video)</label>
                <div className="flex items-start gap-4">
                  <div className="w-48 aspect-video rounded-lg border border-gray-200 overflow-hidden bg-gray-50 flex-shrink-0">
                    {storeSettings.heroMediaType === 'video' ? (
                      <video src={storeSettings.heroMediaUrl || ''} muted loop playsInline autoPlay className="w-full h-full object-cover" />
                    ) : (
                      <img src={storeSettings.heroMediaUrl || 'https://picsum.photos/seed/hero-packaging/600/450'} alt="Hero preview" className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="space-y-2 flex-1">
                    <input ref={heroFileRef} type="file" accept="image/*,video/mp4,video/webm,video/ogg" onChange={handleHeroMediaUpload} className="hidden" />
                    <button onClick={() => heroFileRef.current?.click()} disabled={heroUploading} className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50">
                      <Upload className="h-4 w-4" />
                      {heroUploading ? 'Uploading...' : 'Upload Image or Video'}
                    </button>
                    <div className="flex items-center gap-3">
                      <label className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs cursor-pointer ${storeSettings.heroMediaType !== 'video' ? 'border-brand-blue bg-blue-50 text-brand-blue' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                        <input type="radio" name="heroMediaType" value="image" checked={storeSettings.heroMediaType !== 'video'} onChange={() => updateStore('heroMediaType', 'image')} className="sr-only" />
                        <Image className="h-3.5 w-3.5" /> Image
                      </label>
                      <label className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs cursor-pointer ${storeSettings.heroMediaType === 'video' ? 'border-brand-blue bg-blue-50 text-brand-blue' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                        <input type="radio" name="heroMediaType" value="video" checked={storeSettings.heroMediaType === 'video'} onChange={() => updateStore('heroMediaType', 'video')} className="sr-only" />
                        <Film className="h-3.5 w-3.5" /> Video
                      </label>
                    </div>
                    <input type="text" value={storeSettings.heroMediaUrl || ''} onChange={e => updateStore('heroMediaUrl', e.target.value)} placeholder="Or paste a URL..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs font-mono" />
                  </div>
                </div>
              </div>

              {/* Hero buttons */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Primary Button Text</label>
                  <input type="text" value={storeSettings.heroButtonText || ''} onChange={e => updateStore('heroButtonText', e.target.value)} placeholder="Browse Catalog" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Primary Button Link</label>
                  <input type="text" value={storeSettings.heroButtonLink || ''} onChange={e => updateStore('heroButtonLink', e.target.value)} placeholder="/category/cat-1" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Secondary Button Text</label>
                  <input type="text" value={storeSettings.heroButton2Text || ''} onChange={e => updateStore('heroButton2Text', e.target.value)} placeholder="Request Quote" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Secondary Button Link</label>
                  <input type="text" value={storeSettings.heroButton2Link || ''} onChange={e => updateStore('heroButton2Link', e.target.value)} placeholder="/login" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>
            </div>
          </div>

          {/* Feature Highlights */}
          <div className="border-t pt-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">Home Page — Feature Highlights</h3>
              <button onClick={openAddHighlight} className="flex items-center gap-1 text-xs text-brand-blue hover:underline">
                <Plus className="h-3.5 w-3.5" /> Add Highlight
              </button>
            </div>
            <p className="text-xs text-gray-400 mb-3">Three cards shown below the hero. Leave empty to use defaults.</p>
            <div className="rounded-lg border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead><tr className="bg-gray-50 border-b border-gray-100"><th className="text-left px-4 py-2 text-gray-500 font-medium">Icon</th><th className="text-left px-4 py-2 text-gray-500 font-medium">Title</th><th className="text-left px-4 py-2 text-gray-500 font-medium">Description</th><th className="px-4 py-2" /></tr></thead>
                <tbody>
                  {featureHighlights.map((h, i) => (
                    <tr key={i} className="border-b border-gray-50 last:border-0">
                      <td className="px-4 py-2 text-gray-500 capitalize">{h.icon}</td>
                      <td className="px-4 py-2 font-medium">{h.title}</td>
                      <td className="px-4 py-2 text-gray-500 text-xs max-w-[200px] truncate">{h.desc}</td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => openEditHighlight(i)} className="p-1 text-gray-400 hover:text-brand-blue rounded"><Edit2 className="h-3.5 w-3.5" /></button>
                          <button onClick={() => handleDeleteHighlight(i)} className="p-1 text-gray-400 hover:text-red-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {featureHighlights.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-400 text-xs">Using defaults (Wide Selection, Fast Delivery, Quality Assured)</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {/* CTA Banner */}
          <div className="border-t pt-8">
            <h3 className="font-semibold text-gray-900 mb-4">Home Page — CTA Banner</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Heading</label>
                <input type="text" value={storeSettings.ctaTitle || ''} onChange={e => updateStore('ctaTitle', e.target.value)} placeholder="Ready to Get Started?" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subtitle</label>
                <textarea rows={2} value={storeSettings.ctaSubtitle || ''} onChange={e => updateStore('ctaSubtitle', e.target.value)} placeholder="Join thousands of businesses..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Primary Button Text</label>
                  <input type="text" value={storeSettings.ctaButtonText || ''} onChange={e => updateStore('ctaButtonText', e.target.value)} placeholder="Get Started Free" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Primary Button Link</label>
                  <input type="text" value={storeSettings.ctaButtonLink || ''} onChange={e => updateStore('ctaButtonLink', e.target.value)} placeholder="/login" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Secondary Button Text</label>
                  <input type="text" value={storeSettings.ctaButton2Text || ''} onChange={e => updateStore('ctaButton2Text', e.target.value)} placeholder="Browse Catalog" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Secondary Button Link</label>
                  <input type="text" value={storeSettings.ctaButton2Link || ''} onChange={e => updateStore('ctaButton2Link', e.target.value)} placeholder="/category/cat-1" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>
            </div>
          </div>

          <div className="border-t pt-8" />

          {/* Footer Content */}
          <div>
            <h3 className="font-semibold text-gray-900 mb-4">Footer Content</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company Description</label>
                <textarea rows={3} value={storeSettings.description || ''} onChange={e => updateStore('description', e.target.value)} placeholder="Short blurb displayed under the logo in the footer" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Facebook URL</label>
                  <input type="url" value={storeSettings.socialFacebook || ''} onChange={e => updateStore('socialFacebook', e.target.value)} placeholder="https://facebook.com/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Instagram URL</label>
                  <input type="url" value={storeSettings.socialInstagram || ''} onChange={e => updateStore('socialInstagram', e.target.value)} placeholder="https://instagram.com/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">LinkedIn URL</label>
                  <input type="url" value={storeSettings.socialLinkedin || ''} onChange={e => updateStore('socialLinkedin', e.target.value)} placeholder="https://linkedin.com/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Twitter / X URL</label>
                  <input type="url" value={storeSettings.socialTwitter || ''} onChange={e => updateStore('socialTwitter', e.target.value)} placeholder="https://twitter.com/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>
            </div>
          </div>

          {/* About Page */}
          <div className="border-t pt-8">
            <h3 className="font-semibold text-gray-900 mb-4">About Page</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Hero Tagline</label>
                <input type="text" value={storeSettings.tagline || ''} onChange={e => updateStore('tagline', e.target.value)} placeholder="Trusted by thousands of businesses worldwide…" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mission Text</label>
                <p className="text-xs text-gray-400 mb-1">Separate paragraphs with a blank line (press Enter twice)</p>
                <textarea rows={6} value={storeSettings.aboutMission || ''} onChange={e => updateStore('aboutMission', e.target.value)} placeholder="PackCatalog started with a simple idea…" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              </div>

              {/* Stats */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Stats</label>
                  <button onClick={openAddStat} className="flex items-center gap-1 text-xs text-brand-blue hover:underline">
                    <Plus className="h-3.5 w-3.5" /> Add Stat
                  </button>
                </div>
                <div className="rounded-lg border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead><tr className="bg-gray-50 border-b border-gray-100"><th className="text-left px-4 py-2 text-gray-500 font-medium">Label</th><th className="text-left px-4 py-2 text-gray-500 font-medium">Value</th><th className="px-4 py-2" /></tr></thead>
                    <tbody>
                      {aboutStats.map((s, i) => (
                        <tr key={i} className="border-b border-gray-50 last:border-0">
                          <td className="px-4 py-2">{s.label}</td>
                          <td className="px-4 py-2 font-semibold text-brand-blue">{s.value}</td>
                          <td className="px-4 py-2">
                            <div className="flex justify-end gap-1">
                              <button onClick={() => openEditStat(i)} className="p-1 text-gray-400 hover:text-brand-blue rounded"><Edit2 className="h-3.5 w-3.5" /></button>
                              <button onClick={() => handleDeleteStat(i)} className="p-1 text-gray-400 hover:text-red-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {aboutStats.length === 0 && <tr><td colSpan={3} className="px-4 py-6 text-center text-gray-400 text-xs">No stats yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Team Members */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Team Members</label>
                  <button onClick={openAddTeam} className="flex items-center gap-1 text-xs text-brand-blue hover:underline">
                    <Plus className="h-3.5 w-3.5" /> Add Member
                  </button>
                </div>
                <div className="rounded-lg border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead><tr className="bg-gray-50 border-b border-gray-100"><th className="text-left px-4 py-2 text-gray-500 font-medium">Name</th><th className="text-left px-4 py-2 text-gray-500 font-medium">Title</th><th className="text-left px-4 py-2 text-gray-500 font-medium">Initials</th><th className="px-4 py-2" /></tr></thead>
                    <tbody>
                      {teamMembers.map((m, i) => (
                        <tr key={i} className="border-b border-gray-50 last:border-0">
                          <td className="px-4 py-2">{m.name}</td>
                          <td className="px-4 py-2 text-gray-500">{m.title}</td>
                          <td className="px-4 py-2"><span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-brand-blue text-white text-xs font-bold">{m.initials}</span></td>
                          <td className="px-4 py-2">
                            <div className="flex justify-end gap-1">
                              <button onClick={() => openEditTeam(i)} className="p-1 text-gray-400 hover:text-brand-blue rounded"><Edit2 className="h-3.5 w-3.5" /></button>
                              <button onClick={() => handleDeleteTeam(i)} className="p-1 text-gray-400 hover:text-red-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {teamMembers.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-400 text-xs">No team members yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Page */}
          <div className="border-t pt-8">
            <h3 className="font-semibold text-gray-900 mb-4">Contact Page</h3>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Business Hours (display text)</label>
                  <input type="text" value={storeSettings.businessHours || ''} onChange={e => updateStore('businessHours', e.target.value)} placeholder="Mon–Fri: 9:00am – 6:00pm" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Business Hours (sub-text)</label>
                  <input type="text" value={storeSettings.businessHoursSub || ''} onChange={e => updateStore('businessHoursSub', e.target.value)} placeholder="Sat: 10:00am – 2:00pm" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
              </div>

              {/* Business hours schedule — drives online/offline logic for the bot */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Business Hours Schedule</label>
                <p className="text-xs text-gray-500 mb-3">Used by the support bot to mark agents online/offline. Times in 24h format (HH:MM).</p>
                <div>
                  <label className="block text-xs text-gray-600 mb-1">Timezone</label>
                  <input
                    type="text"
                    value={storeSettings.businessTimezone || ''}
                    onChange={e => updateStore('businessTimezone', e.target.value)}
                    placeholder="Asia/Kolkata"
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono mb-3"
                  />
                </div>
                <div className="rounded-lg border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase">
                        <th className="text-left px-3 py-2 font-medium">Day</th>
                        <th className="text-left px-3 py-2 font-medium">Open</th>
                        <th className="text-left px-3 py-2 font-medium">Close</th>
                        <th className="text-left px-3 py-2 font-medium">Closed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {schedule.map((row, i) => (
                        <tr key={row.day} className="border-b border-gray-50 last:border-0">
                          <td className="px-3 py-2 capitalize font-medium text-gray-700">{row.day}</td>
                          <td className="px-3 py-2">
                            <input
                              type="time"
                              value={row.open || ''}
                              disabled={row.closed}
                              onChange={e => setSchedule(s => s.map((r, j) => j === i ? { ...r, open: e.target.value } : r))}
                              className="px-2 py-1 border border-gray-200 rounded text-xs disabled:bg-gray-50 disabled:text-gray-400"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="time"
                              value={row.close || ''}
                              disabled={row.closed}
                              onChange={e => setSchedule(s => s.map((r, j) => j === i ? { ...r, close: e.target.value } : r))}
                              className="px-2 py-1 border border-gray-200 rounded text-xs disabled:bg-gray-50 disabled:text-gray-400"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={!!row.closed}
                              onChange={e => setSchedule(s => s.map((r, j) => j === i ? { ...r, closed: e.target.checked } : r))}
                              className="h-4 w-4"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Support bot configuration */}
              <div className="border-t pt-4">
                <h4 className="font-semibold text-gray-900 mb-2">Support Bot</h4>
                <div className="space-y-3">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={storeSettings.botEnabled !== false}
                      onChange={e => updateStore('botEnabled', e.target.checked)}
                      className="mt-1 h-4 w-4"
                    />
                    <div>
                      <p className="text-sm font-medium text-gray-900">Enable on-site support widget</p>
                      <p className="text-xs text-gray-500">Floating chat button shown to all visitors (hidden on admin and auth pages).</p>
                    </div>
                  </label>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Bot greeting</label>
                    <input
                      type="text"
                      value={storeSettings.botGreeting || ''}
                      onChange={e => updateStore('botGreeting', e.target.value)}
                      placeholder="Hi! How can we help today?"
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Support email (fallback)</label>
                    <input
                      type="email"
                      value={storeSettings.supportEmail || ''}
                      onChange={e => updateStore('supportEmail', e.target.value)}
                      placeholder="Leave blank to use store email"
                      className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">Used for offline-hour confirmations. If blank, store email is used.</p>
                  </div>
                </div>
              </div>

              {/* FAQ */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">FAQ Items</label>
                  <button onClick={openAddFaq} className="flex items-center gap-1 text-xs text-brand-blue hover:underline">
                    <Plus className="h-3.5 w-3.5" /> Add FAQ
                  </button>
                </div>
                <div className="rounded-lg border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead><tr className="bg-gray-50 border-b border-gray-100"><th className="text-left px-4 py-2 text-gray-500 font-medium">Question</th><th className="px-4 py-2" /></tr></thead>
                    <tbody>
                      {faqItems.map((f, i) => (
                        <tr key={i} className="border-b border-gray-50 last:border-0">
                          <td className="px-4 py-2 text-gray-700">{f.question}</td>
                          <td className="px-4 py-2">
                            <div className="flex justify-end gap-1">
                              <button onClick={() => openEditFaq(i)} className="p-1 text-gray-400 hover:text-brand-blue rounded"><Edit2 className="h-3.5 w-3.5" /></button>
                              <button onClick={() => handleDeleteFaq(i)} className="p-1 text-gray-400 hover:text-red-500 rounded"><Trash2 className="h-3.5 w-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {faqItems.length === 0 && <tr><td colSpan={2} className="px-4 py-6 text-center text-gray-400 text-xs">No FAQ items yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t">
            <button onClick={handleSaveStore} disabled={storeSaving} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50">
              {storeSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      {/* Marketing Tab */}
      {tab === 'marketing' && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 max-w-2xl space-y-6">
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
            <div className="text-sm">
              <p className="font-medium text-amber-900">Conversion tracking</p>
              <p className="text-amber-700 text-xs mt-0.5">
                Add pixel IDs from your ad networks to enable ViewContent, AddToCart, and Purchase events site-wide.
                Leave a field blank to skip that integration. Individual products can override Meta / GA4 / TikTok IDs.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={!!storeSettings.analyticsEnabled}
              onChange={e => updateStore('analyticsEnabled', e.target.checked)}
              className="mt-1 h-4 w-4 rounded"
            />
            <div>
              <p className="text-sm font-medium text-gray-900">Enable analytics / pixels</p>
              <p className="text-xs text-gray-500 mt-0.5">Master switch. When off, no pixel scripts load anywhere on the site.</p>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Meta (Facebook) Pixel ID</label>
              <input type="text" value={storeSettings.metaPixelId || ''} onChange={e => updateStore('metaPixelId', e.target.value.trim())} placeholder="1234567890123456" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
              <p className="text-[11px] text-gray-400 mt-1">10–20 digits</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Google Tag Manager ID</label>
              <input type="text" value={storeSettings.googleTagManagerId || ''} onChange={e => updateStore('googleTagManagerId', e.target.value.trim().toUpperCase())} placeholder="GTM-XXXXXXX" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
              <p className="text-[11px] text-gray-400 mt-1">Format: GTM-XXXXXXX</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">GA4 Measurement ID</label>
              <input type="text" value={storeSettings.gaMeasurementId || ''} onChange={e => updateStore('gaMeasurementId', e.target.value.trim().toUpperCase())} placeholder="G-XXXXXXX" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
              <p className="text-[11px] text-gray-400 mt-1">Format: G-XXXXXXX</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Google Ads Conversion ID</label>
              <input type="text" value={storeSettings.googleAdsConversionId || ''} onChange={e => updateStore('googleAdsConversionId', e.target.value.trim().toUpperCase())} placeholder="AW-XXXXXXXXX" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Google Ads Conversion Label</label>
              <input type="text" value={storeSettings.googleAdsConversionLabel || ''} onChange={e => updateStore('googleAdsConversionLabel', e.target.value.trim())} placeholder="abc123Xyz" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
              <p className="text-[11px] text-gray-400 mt-1">Optional, paired with Conversion ID</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">TikTok Pixel ID</label>
              <input type="text" value={storeSettings.tiktokPixelId || ''} onChange={e => updateStore('tiktokPixelId', e.target.value.trim().toUpperCase())} placeholder="XXXXXXXXXXXXXXXX" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
              <p className="text-[11px] text-gray-400 mt-1">16–32 alphanumeric uppercase</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Pinterest Tag ID</label>
              <input type="text" value={storeSettings.pinterestTagId || ''} onChange={e => updateStore('pinterestTagId', e.target.value.trim())} placeholder="2612345678912" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Snapchat Pixel ID</label>
              <input type="text" value={storeSettings.snapchatPixelId || ''} onChange={e => updateStore('snapchatPixelId', e.target.value.trim())} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">LinkedIn Insight Tag (Partner ID)</label>
              <input type="text" value={storeSettings.linkedinInsightTagId || ''} onChange={e => updateStore('linkedinInsightTagId', e.target.value.trim())} placeholder="1234567" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hotjar Site ID</label>
              <input type="text" value={storeSettings.hotjarSiteId || ''} onChange={e => updateStore('hotjarSiteId', e.target.value.trim())} placeholder="1234567" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t">
            <button onClick={handleSaveStore} disabled={storeSaving} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50">
              {storeSaving ? 'Saving...' : 'Save Marketing Settings'}
            </button>
          </div>
        </div>
      )}

      {/* Stat Modal */}
      {statsModal && (
        <Modal isOpen={true} title={editingStatIdx !== null ? 'Edit Stat' : 'Add Stat'} onClose={() => setStatsModal(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Label *</label>
              <input type="text" value={statForm.label} onChange={e => setStatForm(p => ({ ...p, label: e.target.value }))} placeholder="Years in Business" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Value *</label>
              <input type="text" value={statForm.value} onChange={e => setStatForm(p => ({ ...p, value: e.target.value }))} placeholder="15+" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setStatsModal(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button onClick={handleSaveStat} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800">
                {editingStatIdx !== null ? 'Update' : 'Add'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Team Member Modal */}
      {teamModal && (
        <Modal isOpen={true} title={editingTeamIdx !== null ? 'Edit Team Member' : 'Add Team Member'} onClose={() => setTeamModal(false)}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input type="text" value={teamForm.name} onChange={e => setTeamForm(p => ({ ...p, name: e.target.value }))} placeholder="Jane Smith" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Initials *</label>
                <input type="text" maxLength={3} value={teamForm.initials} onChange={e => setTeamForm(p => ({ ...p, initials: e.target.value.toUpperCase() }))} placeholder="JS" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Job Title</label>
              <input type="text" value={teamForm.title} onChange={e => setTeamForm(p => ({ ...p, title: e.target.value }))} placeholder="Head of Operations" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bio</label>
              <textarea rows={3} value={teamForm.bio} onChange={e => setTeamForm(p => ({ ...p, bio: e.target.value }))} placeholder="Short bio…" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setTeamModal(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button onClick={handleSaveTeam} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800">
                {editingTeamIdx !== null ? 'Update' : 'Add'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* FAQ Modal */}
      {faqModal && (
        <Modal isOpen={true} title={editingFaqIdx !== null ? 'Edit FAQ' : 'Add FAQ'} onClose={() => setFaqModal(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Question *</label>
              <input type="text" value={faqForm.question} onChange={e => setFaqForm(p => ({ ...p, question: e.target.value }))} placeholder="What is the minimum order quantity?" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Answer *</label>
              <textarea rows={4} value={faqForm.answer} onChange={e => setFaqForm(p => ({ ...p, answer: e.target.value }))} placeholder="MOQ varies by product…" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setFaqModal(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button onClick={handleSaveFaq} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800">
                {editingFaqIdx !== null ? 'Update' : 'Add'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Feature Highlight Modal */}
      {highlightModal && (
        <Modal isOpen={true} title={editingHighlightIdx !== null ? 'Edit Highlight' : 'Add Highlight'} onClose={() => setHighlightModal(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Icon *</label>
              <select value={highlightForm.icon} onChange={e => setHighlightForm(p => ({ ...p, icon: e.target.value }))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                <option value="Package">Package</option>
                <option value="Truck">Truck</option>
                <option value="Shield">Shield</option>
                <option value="Star">Star</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
              <input type="text" value={highlightForm.title} onChange={e => setHighlightForm(p => ({ ...p, title: e.target.value }))} placeholder="Wide Selection" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <input type="text" value={highlightForm.desc} onChange={e => setHighlightForm(p => ({ ...p, desc: e.target.value }))} placeholder="200+ products across 5 categories" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setHighlightModal(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button onClick={handleSaveHighlight} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800">
                {editingHighlightIdx !== null ? 'Update' : 'Add'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Tax Config Modal */}
      {taxModalOpen && (
        <Modal isOpen={true} title={editingTaxId ? 'Edit Tax Rate' : 'New Tax Rate'} onClose={() => setTaxModalOpen(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Label *</label>
              <input type="text" value={taxForm.label} onChange={e => updateTaxForm('label', e.target.value)} placeholder="e.g. Corrugated Box 18%" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">GST Rate *</label>
              <select value={taxForm.gstRate} onChange={e => updateTaxForm('gstRate', Number(e.target.value))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">HSN Code</label>
              <input type="text" value={taxForm.hsnCode} onChange={e => updateTaxForm('hsnCode', e.target.value)} placeholder="e.g. 4819" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={taxForm.isDefault} onChange={e => updateTaxForm('isDefault', e.target.checked)} className="rounded" />
              Set as default
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setTaxModalOpen(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button onClick={handleSaveTax} disabled={taxSaving} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50">
                {taxSaving ? 'Saving...' : editingTaxId ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Preset Name Modal */}
      {presetNameModal && (
        <Modal isOpen={true} title="Save Preset" onClose={() => setPresetNameModal(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preset Name *</label>
              <input type="text" value={presetName} onChange={e => setPresetName(e.target.value)} placeholder="My Custom Theme" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" autoFocus />
            </div>
            <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
              <div className="flex -space-x-1">
                <div className="w-6 h-6 rounded-full border-2 border-white" style={{ background: themeForm.primary }} />
                <div className="w-6 h-6 rounded-full border-2 border-white" style={{ background: themeForm.accent }} />
              </div>
              <span className="text-sm text-gray-600">{themeForm.patternType === 'gradient' ? 'Gradient' : 'Solid'} theme</span>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setPresetNameModal(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button onClick={handleSavePreset} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800">
                <span className="flex items-center gap-1.5"><Check className="h-4 w-4" /> Save</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Shipping Config Modal */}
      {shippingModalOpen && (
        <Modal isOpen={true} title={editingShippingId ? 'Edit Shipping Config' : 'New Shipping Config'} onClose={() => setShippingModalOpen(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Label *</label>
              <input type="text" value={shippingForm.label} onChange={e => updateShippingForm('label', e.target.value)} placeholder="e.g. Standard Shipping" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select value={shippingForm.type} onChange={e => updateShippingForm('type', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                <option value="flat">Flat Rate</option>
                <option value="weight">Weight-based (per 500g)</option>
              </select>
            </div>

            {shippingForm.type === 'flat' ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rate (₹)</label>
                <input type="number" step="0.01" value={shippingForm.flatRate} onChange={e => updateShippingForm('flatRate', Number(e.target.value))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rate per 500g slab (₹)</label>
                <input type="number" step="0.01" value={shippingForm.perSlabRate} onChange={e => updateShippingForm('perSlabRate', Number(e.target.value))} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Free Shipping Threshold (₹) - 0 to disable</label>
              <input type="number" step="0.01" value={shippingForm.freeThreshold} onChange={e => updateShippingForm('freeThreshold', Number(e.target.value))} placeholder="0" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={shippingForm.isActive} onChange={e => updateShippingForm('isActive', e.target.checked)} className="rounded" />
              Active
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setShippingModalOpen(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
              <button onClick={handleSaveShipping} disabled={shippingSaving} className="px-4 py-2 bg-brand-blue text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50">
                {shippingSaving ? 'Saving...' : editingShippingId ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
