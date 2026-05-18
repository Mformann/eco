import { formatPrice } from '../lib/currency';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package, Shield, Truck, Star, ChevronRight, Heart } from 'lucide-react';
import { getProducts } from '../api/products.js';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useCategories } from '../context/CategoriesContext';
import { useStoreSettings } from '../context/StoreSettingsContext';
import usePageTitle from '../hooks/usePageTitle';
import { useTracking } from '../hooks/useTracking';
import Badge from '../components/ui/Badge';
import { handleImgError } from '../lib/imgFallback';

const ICON_MAP = { Package, Truck, Shield, Star };

const DEFAULT_HIGHLIGHTS = [
  { icon: 'Package', title: 'Wide Selection', desc: '200+ products across 5 categories' },
  { icon: 'Truck', title: 'Fast Delivery', desc: 'Worldwide shipping from stock' },
  { icon: 'Shield', title: 'Quality Assured', desc: 'ISO certified production standards' },
];

export default function Home() {
  usePageTitle('');
  const { categories } = useCategories();
  const { settings: cms } = useStoreSettings();
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { isGradient, gradientStyle, accentGradientStyle, primarySolidStyle, accentSolidStyle, primaryTextColors, accentTextColors } = useTheme();
  const { trackPageView } = useTracking();

  useEffect(() => { trackPageView('/'); }, [trackPageView]);

  useEffect(() => {
    getProducts({ featured: true })
      .then(data => {
        const products = Array.isArray(data?.products) ? data.products : [];
        setFeaturedProducts(products.slice(0, 6));
      })
      .catch(err => setError(err.message || 'Failed to load data'))
      .finally(() => setLoading(false));
  }, []);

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

  const heroBadge = cms?.heroBadge || 'B2B Packaging Solutions';
  const heroTitle = cms?.heroTitle || 'Premium Packaging Solutions for Your Business';
  const heroSubtitle = cms?.heroSubtitle || 'Streamline your supply chain with our comprehensive catalog of industrial packaging products. Custom orders, bulk pricing, and worldwide delivery.';
  const heroMediaUrl = cms?.heroMediaUrl || 'https://picsum.photos/seed/hero-packaging/600/450';
  const heroMediaType = cms?.heroMediaType || 'image';
  const heroBtn1Text = cms?.heroButtonText || 'Browse Catalog';
  const heroBtn1Link = cms?.heroButtonLink || (categories.length ? `/category/${categories[0].slug}` : '/');
  const heroBtn2Text = cms?.heroButton2Text || 'Request Quote';
  const heroBtn2Link = cms?.heroButton2Link || '/login';

  const highlights = (() => {
    try {
      const parsed = JSON.parse(cms?.featureHighlights || '[]');
      return parsed.length > 0 ? parsed : DEFAULT_HIGHLIGHTS;
    } catch { return DEFAULT_HIGHLIGHTS; }
  })();

  const ctaTitle = cms?.ctaTitle || 'Ready to Get Started?';
  const ctaSubtitle = cms?.ctaSubtitle || 'Join thousands of businesses who trust PackCatalog for their packaging needs. Get custom pricing for bulk orders.';
  const ctaBtn1Text = cms?.ctaButtonText || 'Get Started Free';
  const ctaBtn1Link = cms?.ctaButtonLink || '/login';
  const ctaBtn2Text = cms?.ctaButton2Text || 'Browse Catalog';
  const ctaBtn2Link = cms?.ctaButton2Link || (categories.length ? `/category/${categories[0].slug}` : '/');

  return (
    <div className="bg-brand-bg">
      {/* Hero */}
      <section className={primaryTextColors.heading} style={isGradient ? gradientStyle : primarySolidStyle}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-28">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <Badge variant="orange" className="mb-4 text-sm">{heroBadge}</Badge>
              <h1 className={`text-4xl md:text-5xl lg:text-6xl font-bold leading-tight mb-6 ${primaryTextColors.heading}`}>
                {heroTitle}
              </h1>
              <p className={`text-lg md:text-xl leading-relaxed mb-8 ${primaryTextColors.body}`}>
                {heroSubtitle}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  to={heroBtn1Link}
                  className="flex items-center gap-2 px-6 py-3 bg-brand-orange text-white font-semibold rounded-xl hover:bg-brand-orange/90 transition-colors"
                >
                  {heroBtn1Text} <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to={heroBtn2Link}
                  className="flex items-center gap-2 px-6 py-3 bg-white/10 text-white font-semibold rounded-xl hover:bg-white/20 border border-white/20 transition-colors"
                >
                  {heroBtn2Text}
                </Link>
              </div>
            </div>
            <div className="hidden md:block">
              {heroMediaType === 'video' ? (
                <video
                  src={heroMediaUrl}
                  autoPlay muted loop playsInline
                  className="rounded-2xl shadow-2xl w-full object-cover"
                />
              ) : (
                <img
                  src={heroMediaUrl}
                  alt="Packaging products"
                  className="rounded-2xl shadow-2xl w-full object-cover"
                  onError={handleImgError}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Feature highlights */}
      <section className="bg-white border-b border-brand-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            {highlights.map(({ icon, title, desc }) => {
              const Icon = ICON_MAP[icon] || Package;
              return (
                <div key={title} className="flex items-start gap-4">
                  <div className="p-3 bg-blue-50 rounded-xl flex-shrink-0">
                    <Icon className="h-6 w-6 text-brand-blue" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">{title}</h3>
                    <p className="text-gray-500 text-sm mt-0.5">{desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-8">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold text-gray-900">Featured Products</h2>
              <p className="text-gray-500 mt-1">Our most popular packaging solutions</p>
            </div>
            <Link
              to={categories.length ? `/category/${categories[0].slug}` : '/'}
              className="flex items-center gap-1 text-brand-blue font-medium hover:text-blue-700 text-sm"
            >
              View all <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(Array.isArray(featuredProducts) ? featuredProducts : []).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900">Browse by Category</h2>
            <p className="text-gray-500 mt-2">Find exactly what you need from our comprehensive catalog</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {(Array.isArray(categories) ? categories : []).map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className="group bg-white rounded-xl border border-brand-border overflow-hidden hover:shadow-lg hover:border-blue-200 transition-all duration-200"
              >
                <div className="aspect-video overflow-hidden">
                  <img
                    src={cat.image}
                    alt={cat.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    onError={handleImgError}
                  />
                </div>
                <div className="p-3">
                  <h3 className="font-semibold text-gray-900 text-sm group-hover:text-brand-blue transition-colors">{cat.name}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{cat.subcategoryCount} subcategories</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className={`rounded-2xl p-10 md:p-14 text-center ${accentTextColors.heading}`} style={isGradient ? accentGradientStyle : accentSolidStyle}>
            <Star className="h-10 w-10 mx-auto mb-4 opacity-80" />
            <h2 className={`text-3xl md:text-4xl font-bold mb-3 ${accentTextColors.heading}`}>{ctaTitle}</h2>
            <p className={`text-lg mb-8 max-w-xl mx-auto ${accentTextColors.body}`}>
              {ctaSubtitle}
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link
                to={ctaBtn1Link}
                className="px-8 py-3 bg-white text-gray-900 font-semibold rounded-xl hover:bg-gray-100 transition-colors"
              >
                {ctaBtn1Text}
              </Link>
              <Link
                to={ctaBtn2Link}
                className="px-8 py-3 bg-black/20 font-semibold rounded-xl hover:bg-black/30 transition-colors border border-white/30 text-inherit"
              >
                {ctaBtn2Text}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function ProductCard({ product }) {
  const { user } = useAuth();
  const { isWishlisted, toggle } = useWishlist();
  const wishlisted = isWishlisted(product.id);

  return (
    <div className="bg-white rounded-xl border border-brand-border overflow-hidden hover:shadow-lg transition-all duration-200 group relative">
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
            onClick={(e) => { e.preventDefault(); toggle(product.id); }}
            className="absolute top-3 right-3 p-2 bg-white/90 rounded-full shadow-sm hover:bg-white transition-colors z-10"
          >
            <Heart className={`h-4 w-4 ${wishlisted ? 'text-red-500 fill-red-500' : 'text-gray-400'}`} />
          </button>
        )}
      </div>
      <div className="p-4">
        <Badge variant={product.status === 'active' ? 'success' : 'warning'} className="mb-2">
          {product.status}
        </Badge>
        <h3 className="font-semibold text-gray-900 leading-snug mb-1">{product.name}</h3>
        {product.reviewCount > 0 && (
          <div className="flex items-center gap-1 mb-1">
            {[1,2,3,4,5].map(i => (
              <Star key={i} className={`h-3 w-3 ${i <= Math.round(product.avgRating) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />
            ))}
            <span className="text-xs text-gray-400 ml-0.5">({product.reviewCount})</span>
          </div>
        )}
        <div className="mb-3">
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
        <Link
          to={`/product/${product.slug || product.id}`}
          className="block w-full text-center px-4 py-2 bg-brand-blue text-white text-sm font-medium rounded-lg hover:bg-brand-blue/90 transition-colors"
        >
          View Details
        </Link>
      </div>
    </div>
  );
}
