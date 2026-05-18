import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Package, Menu, X, ChevronDown, ChevronRight, ShoppingCart, User, LogOut } from 'lucide-react';
import { getSubcategories } from '../../api/subcategories';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useCategories } from '../../context/CategoriesContext';

export default function Navbar() {
  const { itemCount } = useCart();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { categories } = useCategories();
  const [subcategories, setSubcategories] = useState([]);
  const [activeMenu, setActiveMenu] = useState(null);

  useEffect(() => {
    getSubcategories()
      .then(data => {
        if (Array.isArray(data)) {
          setSubcategories(data);
        } else {
          console.error('Expected array for subcategories, got:', data);
          setSubcategories([]);
        }
      })
      .catch((err) => {
        console.error('Failed to load subcategories:', err);
        setSubcategories([]);
      });
  }, []);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const leaveTimer = useRef(null);

  async function handleLogout() {
    await logout();
    setUserMenuOpen(false);
    navigate('/login');
  }

  const handleMouseEnter = useCallback((menu) => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    setActiveMenu(menu);
  }, []);

  const handleMouseLeave = useCallback(() => {
    leaveTimer.current = setTimeout(() => setActiveMenu(null), 150);
  }, []);

  return (
    <header className="bg-white border-b border-brand-border sticky top-0 z-40 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 text-brand-blue font-bold text-xl">
            <Package className="h-7 w-7 text-brand-orange" />
            <span>Pack<span className="text-brand-orange">Catalog</span></span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1">
            {/* Products mega-menu trigger */}
            <div
              className="relative"
              onMouseEnter={() => handleMouseEnter('products')}
              onMouseLeave={handleMouseLeave}
            >
              <button
                className="flex items-center gap-1 px-4 py-2 text-sm font-medium text-gray-700 hover:text-brand-blue rounded-lg hover:bg-gray-50 transition-colors"
              >
                Products <ChevronDown className={`h-4 w-4 transition-transform ${activeMenu === 'products' ? 'rotate-180' : ''}`} />
              </button>

              {activeMenu === 'products' && (
                <div
                  className="fixed left-0 right-0 bg-white border-b border-gray-200 shadow-xl z-50"
                  style={{ top: '64px' }}
                  onMouseEnter={() => handleMouseEnter('products')}
                  onMouseLeave={handleMouseLeave}
                >
                  <div className="max-w-7xl mx-auto px-8 py-8">
                    <div className="grid grid-cols-5 gap-6">
                      {(Array.isArray(categories) ? categories : []).map((cat) => {
                        const subs = (Array.isArray(subcategories) ? subcategories : []).filter(s => s.categoryId === cat.id);
                        return (
                          <div key={cat.id}>
                            <Link
                              to={`/category/${cat.slug}`}
                              className="block font-semibold text-brand-blue hover:text-brand-orange mb-2 text-sm transition-colors"
                              onClick={() => setActiveMenu(null)}
                            >
                              {cat.name}
                            </Link>
                            <ul className="space-y-1">
                              {(Array.isArray(subs) ? subs : []).map(sub => (
                                <li key={sub.id}>
                                  <Link
                                    to={`/subcategory/${sub.slug}`}
                                    className="text-xs text-gray-600 hover:text-brand-orange transition-colors flex items-center gap-1"
                                    onClick={() => setActiveMenu(null)}
                                  >
                                    <ChevronRight className="h-3 w-3" />
                                    {sub.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `px-4 py-2 text-sm font-medium rounded-lg transition-colors ${isActive ? 'text-brand-blue bg-blue-50' : 'text-gray-700 hover:text-brand-blue hover:bg-gray-50'}`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `px-4 py-2 text-sm font-medium rounded-lg transition-colors ${isActive ? 'text-brand-blue bg-blue-50' : 'text-gray-700 hover:text-brand-blue hover:bg-gray-50'}`
              }
            >
              About
            </NavLink>
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                `px-4 py-2 text-sm font-medium rounded-lg transition-colors ${isActive ? 'text-brand-blue bg-blue-50' : 'text-gray-700 hover:text-brand-blue hover:bg-gray-50'}`
              }
            >
              Contact
            </NavLink>

            {user ? (
              <div className="relative ml-3">
                <button
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  data-testid="nav-user-menu"
                  className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-brand-blue border border-brand-blue rounded-lg hover:bg-brand-blue/10 transition-colors"
                >
                  <div className="w-6 h-6 rounded-full bg-brand-blue flex items-center justify-center text-white text-xs font-semibold">
                    {user.name?.charAt(0).toUpperCase() || 'U'}
                  </div>
                  <span className="max-w-[100px] truncate">{user.name?.split(' ')[0]}</span>
                  <ChevronDown className={`h-3 w-3 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {userMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl border border-gray-200 shadow-lg z-50 py-1">
                      <div className="px-4 py-2 border-b border-gray-100">
                        <p className="text-sm font-medium text-gray-900 truncate">{user.name}</p>
                        <p className="text-xs text-gray-500 truncate">{user.email}</p>
                      </div>
                      <Link
                        to="/account"
                        onClick={() => setUserMenuOpen(false)}
                        data-testid="nav-account-link"
                        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                      >
                        <User className="h-4 w-4" /> My Account
                      </Link>
                      <button
                        onClick={handleLogout}
                        data-testid="nav-logout"
                        className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-500 hover:bg-red-50"
                      >
                        <LogOut className="h-4 w-4" /> Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                data-testid="nav-login-link"
                className="ml-3 flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-brand-blue border border-brand-blue rounded-lg hover:bg-brand-blue/10 transition-colors"
              >
                <User className="h-4 w-4" />
                Customer Login
              </Link>
            )}
            <Link
              to="/cart"
              data-testid="nav-cart"
              className="relative ml-2 flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg hover:bg-brand-blue/90 transition-colors"
            >
              <ShoppingCart className="h-4 w-4" />
              Cart
              {itemCount > 0 && (
                <span data-testid="nav-cart-count" className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center bg-brand-orange text-white text-[10px] font-bold rounded-full px-1">
                  {itemCount}
                </span>
              )}
            </Link>
          </nav>

          {/* Mobile hamburger */}
          <button
            className="md:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            data-testid="nav-mobile-toggle"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-gray-200 bg-white shadow-lg">
          <nav className="px-4 py-3 space-y-1">
            {/* Products accordion */}
            <button
              className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg"
              onClick={() => setMobileAccordion(mobileAccordion === 'products' ? null : 'products')}
            >
              <span>Products</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${mobileAccordion === 'products' ? 'rotate-180' : ''}`} />
            </button>
            {mobileAccordion === 'products' && (
              <div className="pl-4 space-y-1">
                {(Array.isArray(categories) ? categories : []).map(cat => {
                  const subs = (Array.isArray(subcategories) ? subcategories : []).filter(s => s.categoryId === cat.id);
                  return (
                    <div key={cat.id}>
                      <Link
                        to={`/category/${cat.slug}`}
                        className="block px-3 py-1.5 text-sm text-brand-blue font-medium hover:bg-brand-blue/10 rounded-lg"
                        onClick={() => setMobileOpen(false)}
                      >
                        {cat.name}
                      </Link>
                      {subs.length > 0 && (
                        <div className="pl-4 space-y-0.5">
                          {(Array.isArray(subs) ? subs : []).map(sub => (
                            <Link
                              key={sub.id}
                              to={`/subcategory/${sub.slug}`}
                              className="flex items-center gap-1 px-3 py-1 text-xs text-gray-600 hover:text-brand-orange rounded-lg"
                              onClick={() => setMobileOpen(false)}
                            >
                              <ChevronRight className="h-3 w-3" />
                              {sub.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <Link
              to="/"
              className="block px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg"
              onClick={() => setMobileOpen(false)}
            >
              Home
            </Link>
            <Link
              to="/about"
              className="block px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg"
              onClick={() => setMobileOpen(false)}
            >
              About
            </Link>
            <Link
              to="/contact"
              className="block px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg"
              onClick={() => setMobileOpen(false)}
            >
              Contact
            </Link>
            {user ? (
              <>
                <Link
                  to="/account"
                  className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-brand-blue border border-brand-blue rounded-lg"
                  onClick={() => setMobileOpen(false)}
                  data-testid="nav-mobile-account-link"
                >
                  <User className="h-4 w-4" />
                  My Account
                </Link>
                <button
                  onClick={() => { handleLogout(); setMobileOpen(false); }}
                  className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-500 hover:bg-red-50 rounded-lg"
                  data-testid="nav-mobile-logout"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-brand-blue border border-brand-blue rounded-lg"
                onClick={() => setMobileOpen(false)}
                data-testid="nav-mobile-login-link"
              >
                <User className="h-4 w-4" />
                Customer Login
              </Link>
            )}
            <Link
              to="/cart"
              className="relative flex items-center gap-2 px-3 py-2 text-sm font-semibold text-white bg-brand-blue rounded-lg"
              onClick={() => setMobileOpen(false)}
              data-testid="nav-mobile-cart"
            >
              <ShoppingCart className="h-4 w-4" />
              Cart
              {itemCount > 0 && (
                <span className="ml-auto min-w-[18px] h-[18px] flex items-center justify-center bg-brand-orange text-white text-[10px] font-bold rounded-full px-1">
                  {itemCount}
                </span>
              )}
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
