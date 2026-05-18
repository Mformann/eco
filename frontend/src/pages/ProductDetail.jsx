import { formatPrice } from '../lib/currency';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, Star, ChevronRight, Package, Check, Heart, ChevronLeft } from 'lucide-react';
import { getProductReviews, submitReview } from '../api/reviews.js';
import { getProductDetailBySlug } from '../api/products.js';

import usePageTitle from '../hooks/usePageTitle';
import Breadcrumb from '../components/ui/Breadcrumb';
import Badge from '../components/ui/Badge';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useTracking } from '../hooks/useTracking';
import { handleImgError } from '../lib/imgFallback';
import { useStoreSettings } from '../context/StoreSettingsContext';
import { trackViewContent, trackAddToCart } from '../lib/pixels';

const TABS = ['Description', 'Specifications', 'Reviews'];

function WishlistButton({ productId }) {
  const { user } = useAuth();
  const { isWishlisted, toggle } = useWishlist();
  if (!user) return null;
  const wishlisted = isWishlisted(productId);
  return (
    <button
      onClick={() => toggle(productId)}
      className={`flex-shrink-0 p-2.5 rounded-xl border transition-colors ${
        wishlisted ? 'bg-red-50 border-red-200 text-red-500' : 'bg-gray-50 border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-200'
      }`}
      title={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
    >
      <Heart className={`h-5 w-5 ${wishlisted ? 'fill-red-500' : ''}`} />
    </button>
  );
}

function getPriceForProduct(product, productFeatures, selectedOptions) {
  let price = product.basePrice;
  for (const feat of productFeatures) {
    const selectedValue = selectedOptions[feat.id];
    if (!selectedValue) continue;
    if (feat.type === 'select') {
      const option = feat.options.find(o => o.id === selectedValue);
      if (option) price += option.priceModifier;
    } else if (feat.type === 'multiselect' && Array.isArray(selectedValue)) {
      for (const optId of selectedValue) {
        const option = feat.options.find(o => o.id === optId);
        if (option) price += option.priceModifier;
      }
    }
  }
  return price;
}

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { trackProductView } = useTracking();
  const { settings } = useStoreSettings();
  const [product, setProduct] = useState(null);
  const [subcategory, setSubcategory] = useState(null);
  const [category, setCategory] = useState(null);
  const [productFeatures, setProductFeatures] = useState([]);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  usePageTitle(product?.name || 'Product');

  const [selectedImage, setSelectedImage] = useState(0);
  const [featureImageUrl, setFeatureImageUrl] = useState(null);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [activeTab, setActiveTab] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [paying, setPaying] = useState(false);
  const [cartAdded, setCartAdded] = useState(false);
  const [cartError, setCartError] = useState('');
  const { addItem } = useCart();

  // Reviews state
  const [reviews, setReviews] = useState([]);
  const [reviewMeta, setReviewMeta] = useState({ total: 0, page: 1, pages: 1, avgRating: null });
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewForm, setReviewForm] = useState({ rating: 0, title: '', body: '' });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitDone, setSubmitDone] = useState(false);

  const fetchReviews = useCallback((productId, page) => {
    setReviewsLoading(true);
    getProductReviews(productId, page)
      .then(data => { setReviews(data.reviews); setReviewMeta(data); })
      .catch(() => {})
      .finally(() => setReviewsLoading(false));
  }, []);

  useEffect(() => {
    if (activeTab === 2 && product) fetchReviews(product.id, reviewPage);
  }, [activeTab, reviewPage, product, fetchReviews]);

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (reviewForm.rating === 0) { setSubmitError('Please select a star rating'); return; }
    if (!reviewForm.body.trim()) { setSubmitError('Please write a review'); return; }
    setSubmitting(true);
    setSubmitError('');
    try {
      await submitReview({ productId: product.id, ...reviewForm });
      setSubmitDone(true);
      setReviewForm({ rating: 0, title: '', body: '' });
      fetchReviews(product.id, 1);
      setReviewPage(1);
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    setError(null);
    setSelectedImage(0);
    setFeatureImageUrl(null);
    setSelectedOptions({});

    getProductDetailBySlug(slug)
      .then((prod) => {
        setProduct(prod);
        setSubcategory(prod.subcategory ?? null);
        setCategory(prod.subcategory?.category ?? null);
        setProductFeatures(prod.featureDetails ?? []);
        setRelatedProducts((prod.related ?? []).slice(0, 4));
        trackProductView(prod.id, prod.name);
        trackViewContent(prod, settings);
      })
      .catch(err => setError(err.message || 'Failed to load product'))
      .finally(() => setLoading(false));
  }, [slug, trackProductView, settings]);

  const price = useMemo(() => {
    if (!product) return 0;
    return getPriceForProduct(product, productFeatures, selectedOptions);
  }, [product, productFeatures, selectedOptions]);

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

  if (!product) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-gray-400">
        <Package className="h-16 w-16 mb-4" />
        <p className="text-xl font-medium">Product not found</p>
        <Link to="/" className="mt-4 text-brand-blue hover:underline">Back to Home</Link>
      </div>
    );
  }

  function handleOptionChange(featureId, optionId, type) {
    setSelectedOptions(prev => {
      if (type === 'select') {
        return { ...prev, [featureId]: optionId };
      } else if (type === 'multiselect') {
        const current = prev[featureId] || [];
        const exists = current.includes(optionId);
        return {
          ...prev,
          [featureId]: exists ? current.filter(o => o !== optionId) : [...current, optionId],
        };
      }
      return prev;
    });

    const feat = productFeatures.find(f => f.id === featureId);
    if (feat?.imageUrl) {
      if (type === 'select') {
        setFeatureImageUrl(optionId ? feat.imageUrl : null);
      } else if (type === 'multiselect') {
        const current = (selectedOptions[featureId] || []);
        const willHaveSelection = current.includes(optionId)
          ? current.filter(o => o !== optionId).length > 0
          : true;
        setFeatureImageUrl(willHaveSelection ? feat.imageUrl : null);
      }
    }
  }

  async function handleBuyNow() {
    setPaying(true);
    try {
      await addItem({
        productId: product.id,
        name: product.name,
        quantity,
        unitPrice: price,
        selectedOptions,
      });
      trackAddToCart({ ...product, basePrice: price }, quantity, settings);
      navigate('/checkout');
    } catch (err) {
      setCartError(err.response?.data?.error || 'Failed to add to cart');
      setPaying(false);
    }
  }

  async function handleAddToCart() {
    setCartError('');
    try {
      await addItem({
        productId: product.id,
        name: product.name,
        quantity,
        unitPrice: price,
        selectedOptions,
      });
      trackAddToCart({ ...product, basePrice: price }, quantity, settings);
      setCartAdded(true);
      setTimeout(() => setCartAdded(false), 2500);
    } catch (err) {
      setCartError(err.response?.data?.error || 'Failed to add to cart');
    }
  }

  return (
    <div className="bg-brand-bg min-h-screen">
      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <Breadcrumb
          items={[
            { label: 'Home', href: '/' },
            { label: category?.name || 'Category', href: `/category/${category?.slug}` },
            { label: subcategory?.name || 'Subcategory', href: `/subcategory/${subcategory?.slug}` },
            { label: product.name },
          ]}
        />
      </div>

      {/* Product Main */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          {/* Left: Image gallery */}
          <div>
            <div className="rounded-2xl overflow-hidden bg-gray-100 aspect-square mb-3">
              <img
                src={featureImageUrl || product.images[selectedImage]}
                alt={product.name}
                className="w-full h-full object-cover"
                onError={handleImgError}
              />
            </div>
            {product.images.length > 1 && (
              <div className="flex gap-2">
                {product.images.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImage(i)}
                    className={`w-20 h-20 rounded-xl overflow-hidden border-2 transition-colors ${
                      selectedImage === i ? 'border-brand-blue' : 'border-transparent'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" onError={handleImgError} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Product info */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Badge variant={product.status === 'active' ? 'success' : 'warning'}>
                {product.status}
              </Badge>
              {product.featured && <Badge variant="orange">Featured</Badge>}
            </div>

            <div className="flex items-start justify-between gap-3 mb-2">
              <h1 className="text-3xl font-bold text-gray-900">{product.name}</h1>
              <WishlistButton productId={product.id} />
            </div>

            {/* Rating */}
            {product.reviewCount > 0 && (
              <div className="flex items-center gap-1 mb-4">
                {[1, 2, 3, 4, 5].map(i => (
                  <Star key={i} className={`h-4 w-4 ${i <= Math.round(product.avgRating) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                ))}
                <span className="text-sm text-gray-500 ml-1">({product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'})</span>
              </div>
            )}

            {/* Price */}
            <div className="bg-blue-50 rounded-xl p-4 mb-6">
              <p className="text-sm text-gray-500 mb-1">Price per {product.unit}</p>
              {product.discount ? (
                <>
                  <div className="flex items-center gap-3 mb-1">
                    <span className="line-through text-gray-400 text-xl">{formatPrice(price)}</span>
                    <span className="text-4xl font-bold text-brand-blue transition-all duration-200">
                      ₹{(product.discount.type === 'percentage'
                        ? price * (1 - product.discount.value / 100)
                        : Math.max(0, price - product.discount.value)
                      ).toFixed(2)}
                    </span>
                    <span className="bg-green-100 text-green-700 text-sm font-semibold px-3 py-1 rounded-full">
                      {product.discount.type === 'percentage' ? `${product.discount.value}% OFF` : `₹${product.discount.value} OFF`}
                    </span>
                  </div>
                  <p className="text-xs text-green-600 font-medium">{product.discount.name}</p>
                </>
              ) : (
                <>
                  <p className="text-4xl font-bold text-brand-blue transition-all duration-200">
                    {formatPrice(price)}
                  </p>
                  {price !== product.basePrice && (
                    <p className="text-xs text-gray-500 mt-1">
                      Base: {formatPrice(product.basePrice)} + options: +{formatPrice((price - product.basePrice))}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Stock availability badge */}
            {product.availability === 'in_stock' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-50 text-green-700 text-sm font-semibold rounded-full border border-green-200 mb-4">
                <span className="h-2 w-2 rounded-full bg-green-500 inline-block" />
                {product.stock} in stock
              </div>
            )}
            {product.availability === 'out_of_stock' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-700 text-sm font-semibold rounded-full border border-red-200 mb-4">
                <span className="h-2 w-2 rounded-full bg-red-500 inline-block" />
                Out of Stock
              </div>
            )}
            {product.availability === 'low_stock' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-700 text-sm font-semibold rounded-full border border-amber-200 mb-4">
                <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
                Low Stock — Only {product.stock} left
              </div>
            )}

            {product.sku && (
              <p className="text-xs text-gray-500 mb-4">SKU: <span className="font-mono text-gray-700">{product.sku}</span></p>
            )}

            {/* Features / options */}
            {productFeatures.length > 0 && (
              <div className="space-y-4 mb-6">
                {productFeatures.map((feat) => (
                  <div key={feat.id}>
                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                      {feat.name}
                      {feat.affectsPrice && (
                        <span className="ml-1.5 text-xs font-normal text-brand-orange">(affects price)</span>
                      )}
                    </label>
                    {feat.type === 'select' ? (
                      <select
                        value={selectedOptions[feat.id] || ''}
                        onChange={(e) => handleOptionChange(feat.id, e.target.value, 'select')}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                      >
                        <option value="">Select {feat.name}...</option>
                        {feat.options.map(opt => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}{opt.priceModifier > 0 ? ` (+₹${opt.priceModifier.toFixed(2)})` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {feat.options.map(opt => {
                          const selected = (selectedOptions[feat.id] || []).includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              onClick={() => handleOptionChange(feat.id, opt.id, 'multiselect')}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm transition-all ${
                                selected
                                  ? 'bg-brand-blue text-white border-brand-blue'
                                  : 'border-gray-200 text-gray-700 hover:border-brand-blue'
                              }`}
                            >
                              {selected && <Check className="h-3.5 w-3.5" />}
                              {opt.label}
                              {opt.priceModifier > 0 && ` (+₹${opt.priceModifier.toFixed(2)})`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Quantity selector */}
            <div className="flex items-center gap-3 mb-4">
              <label className="text-sm font-semibold text-gray-700">Quantity</label>
              <input
                type="number"
                min="1"
                max={product.stock > 0 ? product.stock : undefined}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Math.min(parseInt(e.target.value) || 1, product.stock > 0 ? product.stock : Infinity)))}
                data-testid="product-quantity"
                className="w-24 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-500">
                × {formatPrice(price)} = {formatPrice((price * quantity))}
              </span>
            </div>

            {/* Tax info — price is exclusive of GST in this catalog */}
            {(product.gstRate != null || product.hsnCode) && (
              <p
                data-testid="tax-info"
                className="text-xs text-gray-500 mb-3 flex flex-wrap gap-x-2 gap-y-0.5"
              >
                <span>Price excludes GST.</span>
                {product.gstRate != null && <span>GST @ {product.gstRate}% applicable at checkout.</span>}
                {product.hsnCode && <span className="font-mono">HSN: {product.hsnCode}</span>}
              </p>
            )}

            {/* CTA */}
            <div className="flex gap-3">
              <button
                onClick={handleBuyNow}
                disabled={paying || product.availability === 'out_of_stock'}
                data-testid="buy-now"
                className="flex-1 flex items-center justify-center gap-2 px-6 py-3 font-semibold rounded-xl bg-brand-blue text-white hover:bg-brand-blue/90 disabled:opacity-50 transition-all"
              >
                {paying ? 'Processing...' : product.availability === 'out_of_stock' ? 'Out of Stock' : 'Buy Now'}
              </button>
              <button
                onClick={handleAddToCart}
                disabled={product.availability === 'out_of_stock' || cartAdded}
                data-testid="add-to-cart"
                className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 font-semibold rounded-xl transition-all ${
                  cartAdded
                    ? 'bg-green-500 text-white'
                    : 'bg-brand-orange text-white hover:bg-brand-orange/90 disabled:opacity-50'
                }`}
              >
                {cartAdded ? (
                  <><Check className="h-5 w-5" /> Added to Cart!</>
                ) : (
                  <><ShoppingCart className="h-5 w-5" /> Add to Cart</>
                )}
              </button>
            </div>

            {cartError && <p className="text-xs text-red-500 mt-2 text-center">{cartError}</p>}
            <p className="text-xs text-gray-400 mt-3 text-center">
              Minimum order quantities apply. Contact us for volume pricing.
            </p>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        <div className="bg-white rounded-2xl border border-brand-border overflow-hidden">
          <div className="flex border-b border-gray-200">
            {TABS.map((tab, i) => (
              <button
                key={tab}
                onClick={() => setActiveTab(i)}
                data-testid={`tab-${tab.toLowerCase()}`}
                className={`px-6 py-4 text-sm font-medium transition-colors ${
                  activeTab === i
                    ? 'text-brand-blue border-b-2 border-brand-blue bg-blue-50/50'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="p-6">
            {activeTab === 0 && (
              <div>
                <p className="text-gray-700 leading-relaxed">{product.description}</p>
                {product.features.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {productFeatures.map(feat => (
                      <li key={feat.id} className="flex items-center gap-2 text-sm text-gray-600">
                        <ChevronRight className="h-4 w-4 text-brand-orange" />
                        Configurable {feat.name} options available
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {activeTab === 1 && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {[
                  ['Product ID', product.id],
                  ['Base Price', `₹${product.basePrice.toFixed(2)} / ${product.unit}`],
                  ['Unit', product.unit],
                  ['Status', product.status],
                  ['Category', category?.name || '—'],
                  ['Subcategory', subcategory?.name || '—'],
                ].map(([label, value]) => (
                  <div key={label} className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500 font-medium">{label}</p>
                    <p className="text-sm text-gray-900 font-semibold mt-0.5 capitalize">{value}</p>
                  </div>
                ))}
              </div>
            )}
            {activeTab === 2 && (
              <div className="space-y-6">
                {/* Summary row */}
                {reviewMeta.avgRating && (
                  <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                    <span className="text-4xl font-bold text-gray-900">{reviewMeta.avgRating}</span>
                    <div>
                      <div className="flex gap-0.5">
                        {[1,2,3,4,5].map(i => (
                          <Star key={i} className={`h-5 w-5 ${i <= Math.round(reviewMeta.avgRating) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />
                        ))}
                      </div>
                      <p className="text-sm text-gray-500 mt-0.5">{reviewMeta.total} {reviewMeta.total === 1 ? 'review' : 'reviews'}</p>
                    </div>
                  </div>
                )}

                {/* Review list */}
                {reviewsLoading ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin h-6 w-6 border-4 border-brand-blue border-t-transparent rounded-full" />
                  </div>
                ) : reviews.length === 0 ? (
                  <p data-testid="reviews-empty-state" className="text-gray-400 text-sm text-center py-8">No reviews yet. Be the first to review this product.</p>
                ) : (
                  <div className="space-y-4" data-testid="reviews-list">
                    {reviews.map(review => (
                      <div key={review.id} data-testid={`review-item-${review.id}`} className="border border-gray-100 rounded-xl p-4">
                        <div className="flex items-start gap-3 mb-2">
                          <div className="w-8 h-8 bg-brand-blue rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                            {review.user?.name?.[0]?.toUpperCase() || '?'}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-semibold text-gray-900">{review.user?.name || 'Anonymous'}</p>
                              {review.verified && (
                                <span className="text-xs text-green-600 font-medium bg-green-50 px-1.5 py-0.5 rounded-full">Verified Purchase</span>
                              )}
                              <span className="text-xs text-gray-400 ml-auto">{new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                            </div>
                            <div className="flex gap-0.5 mt-0.5">
                              {[1,2,3,4,5].map(i => (
                                <Star key={i} className={`h-3.5 w-3.5 ${i <= review.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'}`} />
                              ))}
                            </div>
                          </div>
                        </div>
                        {review.title && <p className="text-sm font-semibold text-gray-800 mb-1">{review.title}</p>}
                        <p className="text-sm text-gray-600">{review.body}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pagination */}
                {reviewMeta.pages > 1 && (
                  <div className="flex items-center justify-between pt-2">
                    <p className="text-xs text-gray-500">Page {reviewMeta.page} of {reviewMeta.pages}</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setReviewPage(p => Math.max(1, p - 1))}
                        disabled={reviewPage === 1}
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setReviewPage(p => Math.min(reviewMeta.pages, p + 1))}
                        disabled={reviewPage === reviewMeta.pages}
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Write a review */}
                {user && (
                  <div className="border-t border-gray-100 pt-6">
                    <h4 className="font-semibold text-gray-900 mb-4">Write a Review</h4>
                    {submitDone ? (
                      <div data-testid="review-pending-banner" className="bg-green-50 border border-green-200 rounded-xl px-4 py-3">
                        <p className="text-sm text-green-700 font-medium">Thank you! Your review has been submitted and is awaiting moderation.</p>
                        <p className="text-xs text-green-600 mt-1">It will appear on this page once approved by our team.</p>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitReview} className="space-y-4" data-testid="review-form">
                        {/* Star picker */}
                        <div>
                          <label className="text-sm font-medium text-gray-700 block mb-1">Rating</label>
                          <div className="flex gap-1">
                            {[1,2,3,4,5].map(i => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setReviewForm(f => ({ ...f, rating: i }))}
                                data-testid={`review-rating-${i}`}
                                className="p-0.5"
                              >
                                <Star className={`h-7 w-7 transition-colors ${i <= reviewForm.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300 hover:text-yellow-300'}`} />
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-700 block mb-1">Title <span className="text-gray-400 font-normal">(optional)</span></label>
                          <input
                            type="text"
                            value={reviewForm.title}
                            onChange={e => setReviewForm(f => ({ ...f, title: e.target.value }))}
                            placeholder="Summarise your experience"
                            maxLength={100}
                            data-testid="review-title"
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-700 block mb-1">Review</label>
                          <textarea
                            value={reviewForm.body}
                            onChange={e => setReviewForm(f => ({ ...f, body: e.target.value }))}
                            placeholder="Tell others what you think about this product…"
                            rows={3}
                            maxLength={1000}
                            data-testid="review-body"
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue resize-none"
                          />
                        </div>
                        {submitError && <p className="text-sm text-red-600" data-testid="review-error">{submitError}</p>}
                        <button
                          type="submit"
                          disabled={submitting}
                          data-testid="review-submit"
                          className="px-5 py-2 bg-brand-blue text-white text-sm font-medium rounded-lg hover:bg-brand-blue/90 transition-colors disabled:opacity-60"
                        >
                          {submitting ? 'Submitting…' : 'Submit Review'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Related products */}
      {relatedProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <h2 className="text-xl font-bold text-gray-900 mb-5">Related Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {relatedProducts.map((rp) => (
              <Link
                key={rp.id}
                to={`/product/${rp.slug || rp.id}`}
                className="group bg-white rounded-xl border border-brand-border overflow-hidden hover:shadow-md transition-all"
              >
                <div className="aspect-video overflow-hidden bg-gray-50">
                  <img src={rp.images?.[0]} alt={rp.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" onError={handleImgError} />
                </div>
                <div className="p-3">
                  <p className="text-sm font-semibold text-gray-900 group-hover:text-brand-blue transition-colors">{rp.name}</p>
                  {rp.discount ? (
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="line-through text-gray-400 text-xs">{formatPrice(rp.basePrice)}</span>
                      <span className="text-brand-blue font-bold text-sm">{formatPrice(rp.discountedPrice)}</span>
                      <span className="bg-green-100 text-green-700 text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                        {rp.discount.type === 'percentage' ? `${rp.discount.value}%` : `₹${rp.discount.value}`} OFF
                      </span>
                    </div>
                  ) : (
                    <p className="text-brand-blue font-bold text-sm mt-0.5">{formatPrice(rp.basePrice)}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
