import { formatPrice } from '../lib/currency';
import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { X, SlidersHorizontal, ChevronDown, ChevronUp, Heart, Star } from 'lucide-react';
import { getSubcategoryBySlug } from '../api/subcategories.js';
import { getProducts } from '../api/products.js';
import usePageTitle from '../hooks/usePageTitle';
import { useTracking } from '../hooks/useTracking';
import Breadcrumb from '../components/ui/Breadcrumb';
import Badge from '../components/ui/Badge';
import { handleImgError } from '../lib/imgFallback';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';

const FILTER_GROUPS = [
  {
    id: 'availability',
    label: 'Availability',
    options: ['In Stock', 'Low Stock', 'Out of Stock'],
  },
  {
    id: 'price',
    label: 'Price Range',
    options: ['Under ₹1', '₹1 – ₹5', '₹5 – ₹20', 'Over ₹20'],
  },
  {
    id: 'status',
    label: 'Status',
    options: ['Active', 'Featured'],
  },
];

export default function SubcategoryPage() {
  const { slug } = useParams();
  const { trackPageView } = useTracking();
  const [subcategory, setSubcategory] = useState(null);
  const [category, setCategory] = useState(null);
  const [rawProducts, setRawProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  usePageTitle(subcategory?.name || 'Subcategory');
  const [openFilters, setOpenFilters] = useState(['availability']);
  const [activeFilters, setActiveFilters] = useState({});
  const [sortBy, setSortBy] = useState('default');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => { trackPageView(`/subcategory/${slug}`); }, [slug, trackPageView]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); // eslint-disable-line react-hooks/set-state-in-effect -- reset loading on route param change
    setError(null);
    getSubcategoryBySlug(slug)
      .then((sub) => {
        if (cancelled) return;
        setSubcategory(sub);
        setCategory(sub.category ?? null);
        return getProducts({ subcategoryId: sub.id });
      })
      .then((data) => {
        if (cancelled || !data) return;
        setRawProducts(data.products || []);
      })
      .catch(err => {
        if (cancelled) return;
        setError(err.message || 'Failed to load subcategory');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [slug]);

  const filteredProducts = useMemo(() => {
    let list = rawProducts;
    const hasActiveFilters = Object.keys(activeFilters).some(k => activeFilters[k]?.length > 0);
    if (!hasActiveFilters) return list;

    // Availability filter
    if (activeFilters.availability?.length > 0) {
      const avMap = { 'In Stock': 'in_stock', 'Low Stock': 'low_stock', 'Out of Stock': 'out_of_stock' };
      const allowed = activeFilters.availability.map(o => avMap[o]).filter(Boolean);
      list = list.filter(p => allowed.includes(p.availability));
    }

    // Price range filter
    if (activeFilters.price?.length > 0) {
      list = list.filter(p => {
        const bp = p.basePrice;
        return activeFilters.price.some(range => {
          if (range === 'Under ₹1') return bp < 1;
          if (range === '₹1 – ₹5') return bp >= 1 && bp <= 5;
          if (range === '₹5 – ₹20') return bp > 5 && bp <= 20;
          if (range === 'Over ₹20') return bp > 20;
          return false;
        });
      });
    }

    // Status filter
    if (activeFilters.status?.length > 0) {
      list = list.filter(p => {
        if (activeFilters.status.includes('Active') && p.status === 'active') return true;
        if (activeFilters.status.includes('Featured') && p.featured) return true;
        return false;
      });
    }

    return list;
  }, [rawProducts, activeFilters]);

  const sortedProducts = useMemo(() => {
    const list = [...filteredProducts];
    if (sortBy === 'price-asc') list.sort((a, b) => a.basePrice - b.basePrice);
    if (sortBy === 'price-desc') list.sort((a, b) => b.basePrice - a.basePrice);
    if (sortBy === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [filteredProducts, sortBy]);

  function toggleFilter(groupId, option) {
    setActiveFilters(prev => {
      const current = prev[groupId] || [];
      const exists = current.includes(option);
      return {
        ...prev,
        [groupId]: exists ? current.filter(o => o !== option) : [...current, option],
      };
    });
  }

  function removeFilter(groupId, option) {
    setActiveFilters(prev => ({
      ...prev,
      [groupId]: (prev[groupId] || []).filter(o => o !== option),
    }));
  }

  function toggleFilterGroup(id) {
    setOpenFilters(prev =>
      prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
    );
  }

  const activeChips = Object.entries(activeFilters).flatMap(([groupId, opts]) =>
    opts.map(opt => ({ groupId, opt, label: `${FILTER_GROUPS.find(g => g.id === groupId)?.label}: ${opt}` }))
  );

  if (loading) {
    return (
      <div className="flex justify-center py-32">
        <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error) {
    return <div className="text-center py-16 text-red-500">{error}</div>;
  }

  if (!subcategory) {
    return <div className="p-8 text-center text-gray-500">Subcategory not found</div>;
  }

  return (
    <div className="bg-brand-bg min-h-screen">
      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <Breadcrumb
          items={[
            { label: 'Home', href: '/' },
            { label: category?.name || 'Category', href: `/category/${category?.slug}` },
            { label: subcategory.name },
          ]}
        />
      </div>

      {/* Header */}
      <div className="bg-white border-b border-brand-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <h1 className="text-3xl font-bold text-gray-900">{subcategory.name}</h1>
          <p className="text-gray-500 mt-1">{sortedProducts.length} products</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex gap-8">
          {/* Mobile filter button */}
          <button
            className="lg:hidden flex items-center gap-2 px-4 py-2 mb-4 bg-white border border-brand-border rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
            onClick={() => setMobileFiltersOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>

          {/* Mobile filter overlay */}
          {mobileFiltersOpen && (
            <div className="fixed inset-0 z-50 lg:hidden">
              <div className="absolute inset-0 bg-black/40" onClick={() => setMobileFiltersOpen(false)} />
              <div className="absolute right-0 top-0 h-full w-80 max-w-full bg-white shadow-xl p-5 overflow-y-auto">
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-brand-blue" />
                    <h2 className="font-semibold text-gray-900">Filters</h2>
                  </div>
                  <button onClick={() => setMobileFiltersOpen(false)} className="p-1 text-gray-400 hover:text-gray-600">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                {FILTER_GROUPS.map((group) => (
                  <div key={group.id} className="mb-4 border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                    <button
                      className="flex items-center justify-between w-full text-sm font-medium text-gray-700 mb-2"
                      onClick={() => toggleFilterGroup(group.id)}
                    >
                      {group.label}
                      {openFilters.includes(group.id) ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    {openFilters.includes(group.id) && (
                      <div className="space-y-2">
                        {group.options.map((opt) => {
                          const checked = (activeFilters[group.id] || []).includes(opt);
                          return (
                            <label key={opt} className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer hover:text-gray-900">
                              <input type="checkbox" checked={checked} onChange={() => toggleFilter(group.id, opt)} className="rounded border-gray-300 text-brand-blue focus:ring-brand-blue" />
                              {opt}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sidebar Filters (desktop) */}
          <aside className="hidden lg:block w-64 flex-shrink-0">
            <div className="bg-white rounded-xl border border-brand-border p-5 sticky top-24">
              <div className="flex items-center gap-2 mb-5">
                <SlidersHorizontal className="h-4 w-4 text-brand-blue" />
                <h2 className="font-semibold text-gray-900">Filters</h2>
              </div>
              {FILTER_GROUPS.map((group) => (
                <div key={group.id} className="mb-4 border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                  <button
                    className="flex items-center justify-between w-full text-sm font-medium text-gray-700 mb-2"
                    onClick={() => toggleFilterGroup(group.id)}
                  >
                    {group.label}
                    {openFilters.includes(group.id) ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {openFilters.includes(group.id) && (
                    <div className="space-y-2">
                      {group.options.map((opt) => {
                        const checked = (activeFilters[group.id] || []).includes(opt);
                        return (
                          <label key={opt} className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer hover:text-gray-900">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleFilter(group.id, opt)}
                              className="rounded border-gray-300 text-brand-blue focus:ring-brand-blue"
                            />
                            {opt}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </aside>

          {/* Main content */}
          <div className="flex-1 min-w-0">
            {/* Active filter chips + sort */}
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <div className="flex flex-wrap gap-2 flex-1">
                {activeChips.map(({ groupId, opt, label }) => (
                  <span
                    key={`${groupId}-${opt}`}
                    className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-brand-blue rounded-full text-sm"
                  >
                    {label}
                    <button onClick={() => removeFilter(groupId, opt)} className="hover:text-red-500">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-blue ml-auto"
              >
                <option value="default">Sort: Default</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>

            {/* Product grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {sortedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
              {sortedProducts.length === 0 && (
                <div className="col-span-3 text-center py-16 text-gray-400">
                  <p className="text-lg">No products found</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductCard({ product }) {
  const { user } = useAuth();
  const { isWishlisted, toggle } = useWishlist();
  const wishlisted = isWishlisted(product.id);

  return (
    <Link
      to={`/product/${product.slug || product.id}`}
      className="group bg-white rounded-xl border border-brand-border overflow-hidden hover:shadow-lg hover:border-blue-200 transition-all duration-200 relative"
    >
      <div className="aspect-video overflow-hidden bg-gray-50">
        <img
          src={product.images?.[0]}
          alt={product.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={handleImgError}
        />
        {product.availability === 'out_of_stock' && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-10 pointer-events-none">
            <span className="bg-red-600 text-white text-xs font-semibold px-3 py-1 rounded-full tracking-wide">Out of Stock</span>
          </div>
        )}
        {user && (
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(product.id); }}
            className="absolute top-3 right-3 p-2 bg-white/90 rounded-full shadow-sm hover:bg-white transition-colors z-10"
          >
            <Heart className={`h-4 w-4 ${wishlisted ? 'text-red-500 fill-red-500' : 'text-gray-400'}`} />
          </button>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between mb-2">
          <Badge variant={product.status === 'active' ? 'success' : 'warning'}>
            {product.status}
          </Badge>
          {product.featured && <Badge variant="orange">Featured</Badge>}
        </div>
        <h3 className="font-semibold text-gray-900 leading-snug group-hover:text-brand-blue transition-colors">{product.name}</h3>
        {product.reviewCount > 0 && (
          <div className="flex items-center gap-1 mt-1">
            {[1,2,3,4,5].map(i => (
              <Star key={i} className={`h-3 w-3 ${i <= Math.round(product.avgRating) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />
            ))}
            <span className="text-xs text-gray-400 ml-0.5">({product.reviewCount})</span>
          </div>
        )}
        <div className="mt-1">
          {product.discount ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="line-through text-gray-400 text-sm">{formatPrice(product.basePrice)}</span>
              <span className="text-brand-blue font-bold text-lg">{formatPrice(product.discountedPrice)}</span>
              <span className="bg-green-100 text-green-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                {product.discount.type === 'percentage' ? `${product.discount.value}% OFF` : `₹${product.discount.value} OFF`}
              </span>
            </div>
          ) : (
            <p className="text-brand-blue font-bold text-lg">
              {formatPrice(product.basePrice)}{' '}
              <span className="text-sm font-normal text-gray-500">/ {product.unit}</span>
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
