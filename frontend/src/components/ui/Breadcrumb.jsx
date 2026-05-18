import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export default function Breadcrumb({ items }) {
  return (
    <nav className="flex items-center space-x-1 text-sm">
      {items.map((item, index) => (
        <span key={index} className="flex items-center">
          {index > 0 && <ChevronRight className="h-4 w-4 text-gray-400 mx-1" />}
          {item.href && index < items.length - 1 ? (
            <Link
              to={item.href}
              className="text-brand-textSecondary hover:text-brand-blue transition-colors"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-brand-textPrimary font-medium">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
