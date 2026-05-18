import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowRight, Package } from 'lucide-react';
import { getCategoryBySlug } from '../api/categories.js';
import usePageTitle from '../hooks/usePageTitle';
import { useTracking } from '../hooks/useTracking';
import Breadcrumb from '../components/ui/Breadcrumb';
import { useTheme } from '../context/ThemeContext';
import { handleImgError } from '../lib/imgFallback';

export default function CategoryPage() {
  const { slug } = useParams();
  const { isGradient, gradientStyle, primarySolidStyle, primaryTextColors } = useTheme();
  const { trackPageView } = useTracking();

  useEffect(() => { trackPageView(`/category/${slug}`); }, [slug, trackPageView]);
  const [category, setCategory] = useState(null);
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  usePageTitle(category?.name || 'Category');

  useEffect(() => {
    let cancelled = false;
    setLoading(true); // eslint-disable-line react-hooks/set-state-in-effect -- reset loading on route param change
    setError(null);
    getCategoryBySlug(slug)
      .then((cat) => {
        if (cancelled) return;
        const { subcategories: subcats, ...rest } = cat;
        setCategory(rest);
        setSubs(subcats || []);
      })
      .catch(err => {
        if (cancelled) return;
        setError(err.message || 'Failed to load category');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [slug]);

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

  if (!category) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-gray-400">
        <Package className="h-16 w-16 mb-4" />
        <p className="text-xl font-medium">Category not found</p>
        <Link to="/" className="mt-4 text-brand-blue hover:underline">Back to Home</Link>
      </div>
    );
  }

  return (
    <div className="bg-brand-bg min-h-screen">
      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <Breadcrumb
          items={[
            { label: 'Home', href: '/' },
            { label: category.name },
          ]}
        />
      </div>

      {/* Category Hero */}
      <section className={`relative overflow-hidden ${primaryTextColors.heading}`} style={isGradient ? gradientStyle : primarySolidStyle}>
        <div className="absolute inset-0">
          <img
            src={category.image}
            alt={category.name}
            className="w-full h-full object-cover opacity-20"
            onError={handleImgError}
          />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <h1 className={`text-4xl md:text-5xl font-bold mb-4 ${primaryTextColors.heading}`}>{category.name}</h1>
          <p className={`text-lg max-w-2xl ${primaryTextColors.body}`}>
            Explore our complete range of {category.name.toLowerCase()} products. Industrial quality, customizable options, and competitive bulk pricing for B2B buyers.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <span className="px-3 py-1 bg-white/20 rounded-full text-sm font-medium">
              {category.subcategoryCount} Subcategories
            </span>
          </div>
        </div>
      </section>

      {/* Subcategories Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Browse Subcategories</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {subs.map((sub) => (
            <Link
              key={sub.id}
              to={`/subcategory/${sub.slug}`}
              className="group bg-white rounded-xl border border-brand-border overflow-hidden hover:shadow-lg hover:border-blue-200 transition-all duration-200"
            >
              <div className="aspect-video overflow-hidden bg-gray-50">
                <img
                  src={sub.image}
                  alt={sub.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={handleImgError}
                />
              </div>
              <div className="p-5">
                <h3 className="font-bold text-gray-900 text-lg group-hover:text-brand-blue transition-colors">{sub.name}</h3>
                <p className="text-gray-500 text-sm mt-1">{sub.productCount} products available</p>
                <div className="mt-4 flex items-center gap-1 text-brand-blue font-medium text-sm group-hover:gap-2 transition-all">
                  Browse Products <ArrowRight className="h-4 w-4" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
