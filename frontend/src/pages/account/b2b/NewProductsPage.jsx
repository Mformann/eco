import { useEffect, useState, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { getNewProducts, markNewProductsRead } from '../../../api/b2b.js';
import { formatPrice } from '../../../lib/currency';
import { handleImgError } from '../../../lib/imgFallback';
import usePageTitle from '../../../hooks/usePageTitle';

const PAGE_SIZE = 12;

export default function NewProductsPage() {
  usePageTitle('New Products');

  const [page, setPage] = useState(1);
  const [data, setData] = useState({ products: [], total: 0, pages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const markedRef = useRef(false);

  const load = useCallback(async (p) => {
    setLoading(true);
    setError('');
    try {
      const res = await getNewProducts({ page: p, limit: PAGE_SIZE });
      setData(res);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load new products');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(page); }, [page, load]);

  // Fire mark-read exactly once per mount — advances `lastNewProductsVisitAt`.
  // Done after the first page load so users see the NEW badges before they
  // disappear on refresh.
  useEffect(() => {
    if (markedRef.current) return;
    if (loading) return;
    markedRef.current = true;
    markNewProductsRead().catch(() => { /* silent, non-fatal */ });
  }, [loading]);

  const totalPages = data.pages || 1;

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="h-5 w-5 text-brand-orange" />
            <h1 className="text-2xl font-bold text-gray-900">New Products</h1>
          </div>
          <p className="text-gray-500 text-sm">
            Latest additions to our catalog — curated for our B2B partners.
          </p>
        </div>
        <span className="text-sm text-gray-500 whitespace-nowrap pt-1">
          {data.total} total
        </span>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="animate-spin h-8 w-8 border-4 border-brand-blue border-t-transparent rounded-full" />
        </div>
      ) : data.products.length === 0 ? (
        <div className="text-center py-24 text-gray-500 bg-white rounded-xl border border-gray-200">
          <Sparkles className="h-8 w-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm">No products to show right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.products.map((p) => (
            <Link
              key={p.id}
              to={`/product/${p.slug || p.id}`}
              className="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-lg hover:border-blue-200 transition-all duration-200 group relative"
            >
              {p.isNew && (
                <span className="absolute top-3 left-3 z-10 bg-brand-orange text-white text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                  New
                </span>
              )}
              <div className="aspect-video overflow-hidden bg-gray-50">
                <img
                  src={p.images?.[0] || ''}
                  alt={p.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={handleImgError}
                />
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-gray-900 leading-snug mb-1 group-hover:text-brand-blue transition-colors">
                  {p.name}
                </h3>
                <p className="text-brand-blue font-bold">
                  {formatPrice(p.basePrice)}
                  {p.unit && <span className="text-sm font-normal text-gray-500"> / {p.unit}</span>}
                </p>
                <p className="text-[11px] text-gray-400 mt-1">
                  Added {new Date(p.createdAt).toLocaleDateString()}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-6">
          <p className="text-sm text-gray-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
