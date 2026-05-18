import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Package, Users, Tag, ShoppingBag, TrendingUp, Plus, Eye, Edit,
  BarChart3, Settings, IndianRupee,
} from 'lucide-react';
import { getDashboardStats } from '../../api/dashboard.js';
import usePageTitle from '../../hooks/usePageTitle';
import Badge from '../../components/ui/Badge.jsx';

const ORDER_STATUS_VARIANT = {
  created: 'warning',
  paid: 'info',
  captured: 'info',
  processing: 'warning',
  shipped: 'info',
  delivered: 'success',
  cancelled: 'danger',
  refunded: 'danger',
};

function StatCard({ icon: Icon, label, value, color, bg }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4">
      <div className={`p-3 rounded-xl ${bg}`}>
        <Icon className={`h-6 w-6 ${color}`} />
      </div>
      <div className="flex-1">
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
      </div>
    </div>
  );
}

function formatRupees(amount) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount);
}

export default function DashboardHome() {
  usePageTitle('Dashboard');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .catch(() => setError('Failed to load dashboard stats'))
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
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  const { products, users, categories, orders, recentProducts, recentOrders } = stats;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Welcome back! Here&apos;s what&apos;s happening with PackCatalog.</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Package}      label="Total Products"  value={products.total}  color="text-brand-blue"  bg="bg-blue-50" />
        <StatCard icon={ShoppingBag}  label="Total Orders"    value={orders.total}    color="text-purple-600" bg="bg-purple-50" />
        <StatCard icon={Users}        label="Total Users"     value={users.total}     color="text-green-600"  bg="bg-green-50" />
        <StatCard
          icon={IndianRupee}
          label="Revenue (paid)"
          value={`₹${formatRupees(orders.revenue)}`}
          color="text-orange-600"
          bg="bg-orange-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Recent Products */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Recent Products</h2>
            <Link to="/dashboard/products" className="text-sm text-brand-blue hover:underline">View all</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-500">
                  <th className="text-left px-5 py-3 font-medium">Product</th>
                  <th className="text-left px-5 py-3 font-medium">Category</th>
                  <th className="text-left px-5 py-3 font-medium">Price</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {recentProducts.length === 0 ? (
                  <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">No products yet</td></tr>
                ) : recentProducts.map((product) => (
                  <tr key={product.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        {product.images[0] ? (
                          <img src={product.images[0]} alt="" className="w-9 h-9 rounded-lg object-cover bg-gray-100" />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center">
                            <Package className="h-4 w-4 text-gray-400" />
                          </div>
                        )}
                        <span className="font-medium text-gray-900 truncate max-w-[150px]">{product.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-gray-500 text-xs">
                      {product.subcategory ? `${product.subcategory.category?.name} / ${product.subcategory.name}` : '—'}
                    </td>
                    <td className="px-5 py-3 font-semibold text-gray-900">₹{product.basePrice.toFixed(2)}</td>
                    <td className="px-5 py-3">
                      <Badge variant={product.status === 'active' ? 'success' : 'warning'}>
                        {product.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-center gap-2">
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
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Actions + Summary */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-900 mb-4">Quick Actions</h2>
            <div className="space-y-3">
              {[
                { label: 'Add New Product', to: '/dashboard/products/new', icon: Package, color: 'bg-brand-blue' },
                { label: 'Manage Orders', to: '/dashboard/orders', icon: ShoppingBag, color: 'bg-purple-500' },
                { label: 'View Analytics', to: '/dashboard/analytics', icon: BarChart3, color: 'bg-green-500' },
                { label: 'Settings', to: '/dashboard/settings', icon: Settings, color: 'bg-brand-orange' },
              ].map(({ label, to, icon: Icon, color }) => (
                <Link
                  key={label}
                  to={to}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all group"
                >
                  <div className={`p-2 rounded-lg ${color}`}>
                    <Icon className="h-4 w-4 text-white" />
                  </div>
                  <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">{label}</span>
                  <Plus className="h-4 w-4 text-gray-300 ml-auto group-hover:text-gray-400" />
                </Link>
              ))}
            </div>
          </div>

          {/* Summary */}
          <div className="bg-blue-50 rounded-xl p-4">
            <p className="text-xs font-semibold text-brand-blue uppercase tracking-wider mb-3">System Summary</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Active Products</span>
                <span className="font-semibold text-gray-900">{products.active}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Draft Products</span>
                <span className="font-semibold text-gray-900">{products.draft}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Categories</span>
                <span className="font-semibold text-gray-900">{categories.total}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Pending Orders</span>
                <span className={`font-semibold ${orders.pending > 0 ? 'text-orange-600' : 'text-gray-900'}`}>
                  {orders.pending}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white rounded-xl border border-gray-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">Recent Orders</h2>
          <Link to="/dashboard/orders" className="text-sm text-brand-blue hover:underline">View all</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-gray-500">
                <th className="text-left px-5 py-3 font-medium">Order ID</th>
                <th className="text-left px-5 py-3 font-medium">Customer</th>
                <th className="text-left px-5 py-3 font-medium">Amount</th>
                <th className="text-left px-5 py-3 font-medium">Status</th>
                <th className="text-left px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-gray-400">No orders yet</td></tr>
              ) : recentOrders.map((order) => (
                <tr key={order.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs text-gray-500">{order.id.slice(0, 10)}…</td>
                  <td className="px-5 py-3">
                    <p className="font-medium text-gray-900">{order.customerName || '—'}</p>
                    <p className="text-xs text-gray-400">{order.customerEmail}</p>
                  </td>
                  <td className="px-5 py-3 font-semibold text-gray-900">₹{formatRupees(order.totalAmount)}</td>
                  <td className="px-5 py-3">
                    <Badge variant={ORDER_STATUS_VARIANT[order.status] || 'default'}>
                      {order.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-gray-500 text-xs">
                    {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-5 py-3 text-center">
                    <Link
                      to={`/dashboard/orders/${order.id}`}
                      className="p-1.5 text-gray-400 hover:text-brand-blue hover:bg-blue-50 rounded-lg transition-colors inline-block"
                      title="View order"
                    >
                      <Eye className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
