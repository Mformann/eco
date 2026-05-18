import { formatPrice } from '../../lib/currency';
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Trash2, ShoppingBag } from 'lucide-react';
import { getWishlist } from '../../api/wishlist.js';
import { useWishlist } from '../../context/WishlistContext';
import usePageTitle from '../../hooks/usePageTitle';
import { handleImgError } from '../../lib/imgFallback';

export default function WishlistPage() {
  usePageTitle('Wishlist');
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { toggle } = useWishlist();

  useEffect(() => {
    getWishlist()
      .then(setProducts)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleRemove(productId) {
    try {
      setError(null);
      await toggle(productId);
      setProducts(prev => prev.filter(p => p.id !== productId));
    } catch {
      setError('Failed to remove item from wishlist. Please try again.');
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
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Wishlist</h1>
      <p className="text-gray-500 text-sm mb-6">{products.length} saved items</p>

      {error && (
        <div className="mb-4 flex items-center justify-between bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-4 font-bold hover:text-red-900">&times;</button>
        </div>
      )}

      {products.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <Heart className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 mb-2">Your wishlist is empty</p>
          <Link to="/" className="text-sm text-brand-blue font-medium hover:underline">
            Browse products
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {products.map(product => (
            <div key={product.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden flex">
              <Link to={`/product/${product.slug || product.id}`} className="w-32 h-32 flex-shrink-0 bg-gray-50">
                <img src={product.images?.[0]} alt={product.name} className="w-full h-full object-cover" onError={handleImgError} />
              </Link>
              <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                <div>
                  <Link to={`/product/${product.slug || product.id}`} className="font-semibold text-gray-900 hover:text-brand-blue transition-colors line-clamp-1">
                    {product.name}
                  </Link>
                  <p className="text-brand-blue font-bold mt-1">{formatPrice(product.basePrice)} / {product.unit}</p>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <Link
                    to={`/product/${product.slug || product.id}`}
                    className="flex items-center gap-1 px-3 py-1.5 bg-brand-blue text-white text-xs font-semibold rounded-lg hover:bg-brand-blue/90 transition-colors"
                  >
                    <ShoppingBag className="h-3 w-3" /> View Product
                  </Link>
                  <button
                    onClick={() => handleRemove(product.id)}
                    className="flex items-center gap-1 px-3 py-1.5 text-red-500 text-xs font-medium hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
