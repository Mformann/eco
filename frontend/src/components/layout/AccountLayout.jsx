import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  User, Package, MapPin, Lock, LogOut, Heart, Wallet, Undo2, Award,
  Sparkles, MessageSquare, Megaphone, Briefcase,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getBadges } from '../../api/b2b.js';

const baseItems = [
  { to: '/account', label: 'Profile', icon: User, end: true },
  { to: '/account/orders', label: 'Orders', icon: Package },
  { to: '/account/returns', label: 'Returns', icon: Undo2 },
  { to: '/account/wallet', label: 'Wallet', icon: Wallet },
  { to: '/account/loyalty', label: 'Loyalty', icon: Award },
  { to: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/account/addresses', label: 'Addresses', icon: MapPin },
  { to: '/account/change-password', label: 'Change Password', icon: Lock },
];

// Only rendered for B2B users. The backend still enforces access; this is UX.
const b2bItems = [
  { to: '/account/new-products', label: 'New Products', icon: Sparkles, badge: 'newProducts' },
  { to: '/account/enquiries', label: 'Enquiries', icon: MessageSquare },
  { to: '/account/announcements', label: 'Announcements', icon: Megaphone, badge: 'announcements' },
  { to: '/account/account-manager', label: 'Account Manager', icon: Briefcase },
];

function Badge({ count }) {
  if (!count || count <= 0) return null;
  return (
    <span className="ml-auto inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 bg-brand-orange text-white text-[11px] font-semibold rounded-full">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function AccountLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [badges, setBadges] = useState({ newProducts: 0, announcements: 0 });

  // Poll the unread counters whenever the B2B user navigates between account
  // pages. Keeps the sidebar badges fresh after mark-read actions without
  // needing a shared context or pub/sub.
  useEffect(() => {
    if (!user?.isB2B) return;
    let mounted = true;
    getBadges()
      .then((data) => {
        if (!mounted) return;
        setBadges({
          newProducts: Number(data.newProducts) || 0,
          announcements: Number(data.announcements) || 0,
        });
      })
      .catch(() => { /* silent — cosmetic */ });
    return () => { mounted = false; };
  }, [user?.isB2B, location.pathname]);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const initials = user?.name
    ? user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  const navItems = user?.isB2B ? [...baseItems, ...b2bItems] : baseItems;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar */}
        <aside className="w-full md:w-64 flex-shrink-0">
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {/* User card */}
            <div className="p-5 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-brand-blue flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{user?.name}</p>
                  <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                  {user?.isB2B && (
                    <span className="inline-block mt-1 px-2 py-0.5 bg-blue-50 text-brand-blue text-[10px] font-semibold uppercase tracking-wider rounded">
                      B2B Partner
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Nav links */}
            <nav className="p-2">
              {navItems.map((item) => {
                const badgeCount = item.badge ? badges[item.badge] : 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-brand-blue'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`
                    }
                  >
                    <item.icon className="h-4 w-4 flex-shrink-0" />
                    <span>{item.label}</span>
                    <Badge count={badgeCount} />
                  </NavLink>
                );
              })}

              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-red-500 hover:bg-red-50 rounded-lg transition-colors mt-1"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </nav>
          </div>
        </aside>

        {/* Page content */}
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
