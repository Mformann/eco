import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Edit, Trash2, Eye, ChevronLeft, ChevronRight } from 'lucide-react';
import { getProducts, deleteProduct, updateProductStock } from '../../api/products.js';
import { getSubcategories } from '../../api/subcategories.js';
import { getCategories } from '../../api/categories.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';

const PAGE_SIZE = 5;

export default function ProductsModule() {
  usePageTitle('Products');
  const navigate = useNavigate();
  const [productList, setProductList] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deleteId, setDeleteId] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [stockUpdating, setStockUpdating] = useState({});

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: PAGE_SIZE };
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter !== 'all') params.status = statusFilter;
      const data = await getProducts(params);
      setProductList(data.products);
      setTotal(data.total);
      setTotalPages(data.pages);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch lookup data once
  useEffect(() => {
    Promise.all([getSubcategories(), getCategories()])
      .then(([subs, cats]) => { setSubcategories(subs); setCategories(cats); });
  }, []);

  // Refetch products whenever debounced search, filters, or page change
  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  function getSubcategoryName(subcategoryId) {
    const sub = subcategories.find(s => s.id === subcategoryId);
    const cat = sub ? categories.find(c => c.id === sub.categoryId) : null;
    return sub ? `${cat?.name} / ${sub.name}` : '—';
  }

  async function adjustStock(product, delta) {
    const newStock = Math.max(0, product.stock + delta);
    if (newStock === product.stock) return;
    setProductList(list => list.map(p => p.id === product.id ? { ...p, stock: newStock } : p));
    setStockUpdating(s => ({ ...s, [product.id]: true }));
    try {
      await updateProductStock(product.id, newStock);
    } catch {
      setProductList(list => list.map(p => p.id === product.id ? { ...p, stock: product.stock } : p));
      alert('Failed to update stock');
    } finally {
      setStockUpdating(s => ({ ...s, [product.id]: false }));
    }
  }

  async function confirmDelete() {
    try {
      await deleteProduct(deleteId);
      // Refetch current page (item count may shift)
      fetchProducts();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete product');
    } finally {
      setDeleteId(null);
    }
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
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-gray-500 text-sm mt-1">{total} products total</p>
        </div>
        <button
          onClick={() => navigate('/dashboard/products/new')}
          className="flex items-center gap-2 px-4 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
        >
          <Plus className="h-4 w-4" /> Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-5 py-3 font-medium text-gray-500">Product</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Category</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Price</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Unit</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">GST</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">HSN</th>
                <th className="text-center px-5 py-3 font-medium text-gray-500">Stock</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="text-center px-5 py-3 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {productList.map((product) => (
                <tr key={product.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={product.images[0]}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover bg-gray-100 flex-shrink-0"
                      />
                      <div>
                        <p className="font-medium text-gray-900 truncate max-w-[200px]">{product.name}</p>
                        {product.featured && (
                          <span className="text-xs text-brand-orange font-medium">Featured</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-gray-500 text-xs max-w-[160px]">
                    {getSubcategoryName(product.subcategoryId)}
                  </td>
                  <td className="px-5 py-3 font-semibold text-gray-900">₹{product.basePrice.toFixed(2)}</td>
                  <td className="px-5 py-3 text-gray-500 capitalize">{product.unit}</td>
                  <td className="px-5 py-3 text-gray-700 tabular-nums">{product.gstRate != null ? `${product.gstRate}%` : '—'}</td>
                  <td className="px-5 py-3 text-gray-600 font-mono text-xs">{product.hsnCode || '—'}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1.5 justify-center">
                      <button
                        onClick={() => adjustStock(product, -1)}
                        disabled={product.stock === 0 || !!stockUpdating[product.id]}
                        className="w-6 h-6 flex items-center justify-center rounded border border-gray-200 text-gray-500 hover:bg-gray-100 disabled:opacity-40 transition-colors font-bold text-base leading-none"
                      >−</button>
                      <span className={`w-10 text-center text-sm font-semibold tabular-nums ${
                        product.stock === 0 ? 'text-red-500' :
                        product.stock <= 5 ? 'text-amber-600' : 'text-gray-800'
                      }`}>
                        {product.stock}
                      </span>
                      <button
                        onClick={() => adjustStock(product, 1)}
                        disabled={!!stockUpdating[product.id]}
                        className="w-6 h-6 flex items-center justify-center rounded border border-gray-200 text-gray-500 hover:bg-gray-100 disabled:opacity-40 transition-colors font-bold text-base leading-none"
                      >+</button>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <Badge variant={product.status === 'active' ? 'success' : 'warning'}>
                      {product.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-center gap-1">
                      <Link
                        to={`/product/${product.id}`}
                        className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg transition-colors"
                        title="View"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <Link
                        to={`/dashboard/products/${product.id}/edit`}
                        className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg transition-colors"
                        title="Edit"
                      >
                        <Edit className="h-4 w-4" />
                      </Link>
                      <button
                        onClick={() => setDeleteId(product.id)}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {productList.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-gray-400">
                    No products found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50">
            <p className="text-sm text-gray-500">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
            </p>
            <div className="flex gap-1">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${
                    p === page ? 'bg-brand-blue text-white' : 'text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 disabled:opacity-40 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      {deleteId && (
        <Modal title="Delete Product" onClose={() => setDeleteId(null)} size="sm">
          <p className="text-gray-600 mb-6">
            Are you sure you want to delete this product? This action cannot be undone.
          </p>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => setDeleteId(null)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={confirmDelete}
              className="px-4 py-2 text-sm font-semibold text-white bg-red-500 rounded-lg hover:bg-red-600 transition-colors"
            >
              Delete Product
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
