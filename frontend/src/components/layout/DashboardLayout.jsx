import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Package, LayoutDashboard, Users, Tag, Sliders, Ruler, ShoppingBag, Percent,
  LogOut, ChevronRight, Menu, X, Settings, BarChart3, Star, MessageCircle, Undo2, Wallet, Award,
  MessageSquare, Megaphone,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/dashboard/products', label: 'Products', icon: Package },
  { to: '/dashboard/orders', label: 'Orders', icon: ShoppingBag },
  { to: '/dashboard/returns', label: 'Returns', icon: Undo2 },
  { to: '/dashboard/wallets', label: 'Wallets', icon: Wallet },
  { to: '/dashboard/loyalty', label: 'Loyalty', icon: Award },
  { to: '/dashboard/users', label: 'Users', icon: Users },
  { to: '/dashboard/categories', label: 'Categories', icon: Tag },
  { to: '/dashboard/features', label: 'Features', icon: Sliders },
  { to: '/dashboard/units', label: 'Units', icon: Ruler },
  { to: '/dashboard/offers', label: 'Offers', icon: Percent },
  { to: '/dashboard/enquiries', label: 'Enquiries', icon: MessageSquare },
  { to: '/dashboard/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/dashboard/reviews', label: 'Reviews', icon: Star },
  { to: '/dashboard/support', label: 'Support', icon: MessageCircle },
  { to: '/dashboard/settings', label: 'Settings', icon: Settings },
];

function SidebarLink({ item }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        `flex items-center gap-3 px-4 py-3 text-sm font-medium transition-all duration-150 ${
          isActive
            ? 'border-l-4 border-orange-500 bg-blue-800 text-white pl-3'
            : 'border-l-4 border-transparent text-blue-200 hover:bg-blue-800 hover:text-white'
        }`
      }
    >
      <item.icon className="h-5 w-5 flex-shrink-0" />
      <span>{item.label}</span>
    </NavLink>
  );
}

const ROUTE_TITLES = {
  '/dashboard': 'Overview',
  '/dashboard/products': 'Products',
  '/dashboard/categories': 'Categories',
  '/dashboard/features': 'Features',
  '/dashboard/units': 'Units',
  '/dashboard/users': 'Users',
  '/dashboard/orders': 'Orders',
  '/dashboard/offers': 'Offers',
  '/dashboard/reviews': 'Reviews',
  '/dashboard/analytics': 'Analytics',
  '/dashboard/settings': 'Settings',
  '/dashboard/enquiries': 'Enquiries',
  '/dashboard/announcements': 'Announcements',
};

export default function DashboardLayout({ pageTitle }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pageLabel = ROUTE_TITLES[location.pathname] || pageTitle || 'Overview';

  async function handleLogout() {
    await logout();
    navigate('/admin/login');
  }

  const initials = user?.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : 'AU';

  return (
    <div className="dashboard-shell flex h-screen bg-gray-50 overflow-hidden">
      {/* Overlay (mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-20 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed top-0 left-0 h-screen w-64 bg-[#1E3A8A] flex flex-col z-30
          transition-transform duration-300 ease-in-out
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          md:translate-x-0
        `}
      >
        {/* Logo */}
        <div className="flex items-center gap-2 px-4 py-4 border-b border-blue-800">
          <Package className="h-7 w-7 text-orange-400" />
          <span className="font-bold text-white text-lg">
            Pack<span className="text-orange-400">Catalog</span>
          </span>
          <button
            className="ml-auto md:hidden text-blue-300 hover:text-white"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close dashboard sidebar"
            data-testid="dashboard-sidebar-close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3">
          {navItems.map((item) => (
            <SidebarLink key={item.to} item={item} />
          ))}
        </nav>

        {/* User section */}
        <div className="border-t border-blue-800 p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-orange-500 flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{user?.name}</p>
              <p className="text-xs text-blue-300 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-blue-200 hover:text-white hover:bg-blue-800 rounded-lg transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-h-0 md:ml-64">
        {/* Top header */}
        <header className="bg-white border-b border-gray-200 px-4 md:px-6 py-3 flex items-center gap-4 sticky top-0 z-10">
          <button
            className="md:hidden p-2 rounded-lg text-gray-500 hover:bg-gray-100"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open dashboard sidebar"
            data-testid="dashboard-sidebar-toggle"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <nav className="flex items-center gap-1 text-sm text-gray-500">
              <span>Dashboard</span>
              <ChevronRight className="h-3 w-3" />
              <span className="text-gray-900 font-medium">{pageLabel}</span>
            </nav>
          </div>
          <div className="w-8 h-8 rounded-full bg-[#1E3A8A] flex items-center justify-center text-white text-xs font-semibold">
            {initials}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
