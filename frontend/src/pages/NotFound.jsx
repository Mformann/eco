import { Link } from 'react-router-dom';
import { PackageX } from 'lucide-react';
import usePageTitle from '../hooks/usePageTitle';

export default function NotFound() {
  usePageTitle('Page Not Found');
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
      <PackageX className="h-20 w-20 text-gray-300 mb-6" />
      <h1 className="text-4xl font-bold text-gray-900 mb-2">404</h1>
      <p className="text-lg text-gray-500 mb-6">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Link
        to="/"
        className="inline-block px-6 py-2.5 bg-brand-blue text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition-colors"
      >
        Back to Home
      </Link>
    </div>
  );
}
