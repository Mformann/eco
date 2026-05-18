import usePageTitle from '../hooks/usePageTitle';

export default function Privacy() {
  usePageTitle('Privacy Policy');

  return (
    <div className="max-w-3xl mx-auto px-4 py-16">
      <h1 className="text-3xl font-bold text-gray-900 mb-6">Privacy Policy</h1>
      <div className="prose prose-gray max-w-none space-y-4 text-gray-600">
        <p>
          This privacy policy describes how PackCatalog collects, uses, and protects your personal
          information when you use our website and services.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Information We Collect</h2>
        <p>
          We collect information you provide directly, such as your name, email address, shipping
          address, and payment details when you create an account or place an order.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">How We Use Your Information</h2>
        <p>
          Your information is used to process orders, communicate with you about your account, and
          improve our services. We do not sell your personal data to third parties.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Data Security</h2>
        <p>
          We implement industry-standard security measures to protect your personal information,
          including encrypted data transmission and secure server infrastructure.
        </p>
        <h2 className="text-xl font-semibold text-gray-800 mt-8">Contact Us</h2>
        <p>
          If you have questions about this privacy policy, please contact us through our
          contact page.
        </p>
      </div>
    </div>
  );
}
