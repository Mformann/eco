import usePageTitle from '../hooks/usePageTitle';

export default function Terms() {
  usePageTitle('Terms of Service');

  return (
    <div className="max-w-3xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-bold text-gray-900 mb-6">Terms of Service</h1>
      <div className="prose prose-gray max-w-none space-y-4 text-gray-600">
        <p>
          By accessing and using the PackCatalog website, you agree to be bound by these terms
          of service.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Account Terms</h2>
        <p>
          You are responsible for maintaining the security of your account credentials. You must
          provide accurate and complete information when creating an account.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Orders and Payments</h2>
        <p>
          All orders are subject to availability and price confirmation. We reserve the right to
          refuse or cancel any order. Payment must be completed before order processing begins.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Shipping and Returns</h2>
        <p>
          Shipping times and costs vary by location and order size. Please refer to our shipping
          policy for detailed information on delivery and return procedures.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Limitation of Liability</h2>
        <p>
          PackCatalog shall not be liable for any indirect, incidental, or consequential damages
          arising from your use of our services.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Changes to Terms</h2>
        <p>
          We may update these terms from time to time. Continued use of the website after changes
          constitutes acceptance of the new terms.
        </p>
      </div>
    </div>
  );
}
