import { Link } from 'react-router-dom';
import { Package, Mail, Phone, MapPin, Facebook, Instagram, Linkedin } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useCategories } from '../../context/CategoriesContext';
import { useStoreSettings } from '../../context/StoreSettingsContext';

const FALLBACK = {
  description: 'Your trusted B2B partner for premium packaging solutions. We supply businesses worldwide with high-quality, customizable packaging products.',
  address: '123 Industrial Park Drive, Suite 400, Chicago, IL 60601',
  phone: '+1 (800) 726-2228',
  email: 'sales@packcatalog.com',
};

export default function Footer() {
  const { categories } = useCategories();
  const { settings } = useStoreSettings();
  const { isGradient, gradientStyle, primarySolidStyle, primaryTextColors } = useTheme();

  return (
    <footer className={primaryTextColors.heading} style={isGradient ? gradientStyle : primarySolidStyle}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Column 1: Logo + Description */}
          <div>
            <Link to="/" className="flex items-center gap-2 text-white font-bold text-xl mb-3">
              <Package className="h-6 w-6 text-brand-orange" />
              Pack<span className="text-brand-orange">Catalog</span>
            </Link>
            <p className={`text-sm leading-relaxed mb-4 ${primaryTextColors.body}`}>
              {settings?.description || FALLBACK.description}
            </p>
            <div className="flex gap-3">
              {[
                { icon: Facebook, href: settings?.socialFacebook },
                { icon: Instagram, href: settings?.socialInstagram },
                { icon: Linkedin, href: settings?.socialLinkedin },
              ].map(({ icon: Icon, href }, i) => (
                <a key={i} href={href || '#'} target={href ? '_blank' : undefined} rel="noopener noreferrer"
                  className="p-2 bg-black/20 rounded-lg hover:bg-black/30 transition-colors">
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h3 className="font-semibold text-white mb-4 text-sm uppercase tracking-wider">Quick Links</h3>
            <ul className="space-y-2">
              {[
                { label: 'Home', to: '/' },
                { label: 'About Us', to: '/about' },
                { label: 'Contact', to: '/contact' },
              ].map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.to}
                    className={`hover:text-brand-orange text-sm transition-colors ${primaryTextColors.body}`}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Categories */}
          <div>
            <h3 className="font-semibold text-white mb-4 text-sm uppercase tracking-wider">Categories</h3>
            <ul className="space-y-2">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    to={`/category/${cat.slug}`}
                    className={`hover:text-brand-orange text-sm transition-colors ${primaryTextColors.body}`}
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Contact Info */}
          <div>
            <h3 className="font-semibold text-white mb-4 text-sm uppercase tracking-wider">Contact Info</h3>
            <ul className="space-y-3">
              <li className={`flex items-start gap-3 text-sm ${primaryTextColors.body}`}>
                <MapPin className="h-4 w-4 mt-0.5 text-brand-orange flex-shrink-0" />
                <span>{
                  settings
                    ? [settings.addressLine1, settings.city, settings.state, settings.pincode].filter(Boolean).join(', ') || FALLBACK.address
                    : FALLBACK.address
                }</span>
              </li>
              <li className={`flex items-center gap-3 text-sm ${primaryTextColors.body}`}>
                <Phone className="h-4 w-4 text-brand-orange flex-shrink-0" />
                <span>{settings?.phone || FALLBACK.phone}</span>
              </li>
              <li className={`flex items-center gap-3 text-sm ${primaryTextColors.body}`}>
                <Mail className="h-4 w-4 text-brand-orange flex-shrink-0" />
                <span>{settings?.email || FALLBACK.email}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className={`border-t border-white/20 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm ${primaryTextColors.muted}`}>
          <p>&copy; 2026 PackCatalog Inc. All rights reserved.</p>
          <div className="flex gap-4">
            <Link to="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-white transition-colors">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
