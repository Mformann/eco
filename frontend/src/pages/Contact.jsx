import { useState } from 'react';
import { MapPin, Phone, Mail, Clock, ChevronDown, ChevronUp, Facebook, Instagram, Linkedin } from 'lucide-react';
import { submitContact } from '../api/contact.js';
import { useStoreSettings } from '../context/StoreSettingsContext';
import usePageTitle from '../hooks/usePageTitle';

function safeParse(str, fallback = []) {
  try { return JSON.parse(str); } catch { return fallback; }
}

const DEFAULT_ADDRESS = '123 Industrial Park Drive, Suite 400\nChicago, IL 60601, USA';
const DEFAULT_PHONE = '+1 (800) 726-2228';
const DEFAULT_EMAIL = 'sales@packcatalog.com';
const DEFAULT_HOURS = 'Mon–Fri: 8:00am – 6:00pm CT';
const DEFAULT_HOURS_SUB = 'Sat: 9:00am – 1:00pm CT';

const defaultFaqs = [
  {
    question: 'What is the minimum order quantity (MOQ)?',
    answer:
      'MOQ varies by product. Most standard items have an MOQ of 50 units. Custom-printed packaging typically requires a minimum of 250 units. Check each product page for exact MOQ details.',
  },
  {
    question: 'Do you offer custom branding and private label packaging?',
    answer:
      'Yes! We offer full custom printing including your logo, brand colors, and custom dimensions. Lead times for custom orders are typically 10–15 business days. Contact our sales team for a quote.',
  },
  {
    question: 'How long does shipping take?',
    answer:
      'Standard domestic orders ship within 1–3 business days. International orders typically arrive within 7–14 business days depending on the destination country and customs clearance.',
  },
  {
    question: 'Can I get samples before placing a bulk order?',
    answer:
      'Absolutely. We offer sample kits for most products. Contact us with your product interests and we will dispatch a sample pack within 2–3 business days.',
  },
  {
    question: 'What payment methods do you accept?',
    answer:
      'We accept all major credit cards, bank transfers (ACH/SWIFT), and Net-30 terms for qualified business accounts. Speak with your account manager to set up credit terms.',
  },
];

export default function Contact() {
  usePageTitle('Contact');
  const { settings } = useStoreSettings();

  const address = settings
    ? [settings.addressLine1, settings.addressLine2, settings.city, settings.state, settings.pincode].filter(Boolean).join('\n') || DEFAULT_ADDRESS
    : DEFAULT_ADDRESS;
  const phone = settings?.phone || DEFAULT_PHONE;
  const email = settings?.email || DEFAULT_EMAIL;
  const hours = settings?.businessHours || DEFAULT_HOURS;
  const hoursSub = settings?.businessHoursSub || DEFAULT_HOURS_SUB;
  const faqs = (settings?.faqItems ? safeParse(settings.faqItems, null) : null) || defaultFaqs;

  const contactInfo = [
    { icon: MapPin, label: 'Our Address', value: address },
    { icon: Phone, label: 'Phone', value: phone, sub: hours },
    { icon: Mail, label: 'Email', value: email, sub: 'We reply within 24 hours' },
    { icon: Clock, label: 'Business Hours', value: hours, sub: hoursSub },
  ];

  const [form, setForm] = useState({
    name: '',
    email: '',
    company: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [openFaq, setOpenFaq] = useState(null);

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    try {
      await submitContact({
        name: form.name,
        company: form.company,
        email: form.email,
        phone: form.phone,
        message: form.message,
        productInterest: form.subject,
      });
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to send message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-brand-bg">
      {/* Hero */}
      <section className="bg-gradient-to-br from-brand-blue to-blue-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
          <span className="inline-block bg-brand-orange text-white text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wide mb-4">
            Get in Touch
          </span>
          <h1 className="text-4xl md:text-5xl font-bold mb-4 leading-tight">
            Contact Us
          </h1>
          <p className="text-blue-200 text-lg max-w-2xl">
            Have a question about our products, need a custom quote, or just want to
            say hello? Our team is here to help.
          </p>
        </div>
      </section>

      {/* Contact Info Cards */}
      <section className="py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {contactInfo.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="bg-white rounded-xl border border-brand-border p-6 hover:shadow-md transition-all"
                >
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-brand-blue" />
                  </div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">
                    {item.label}
                  </p>
                  <p className="text-gray-800 font-medium whitespace-pre-line leading-snug">
                    {item.value}
                  </p>
                  {item.sub && (
                    <p className="text-gray-400 text-sm mt-1">{item.sub}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Form + Info */}
      <section className="pb-12 md:pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
            {/* Contact Form */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-brand-border p-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Send Us a Message</h2>

              {submitted ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                    <Mail className="w-8 h-8 text-green-600" />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    Message Received!
                  </h3>
                  <p className="text-gray-500 max-w-sm">
                    Thank you for reaching out. A member of our team will get back
                    to you within 24 hours.
                  </p>
                  <button
                    onClick={() => { setSubmitted(false); setForm({ name: '', email: '', company: '', phone: '', subject: '', message: '' }); }}
                    className="mt-6 px-6 py-2 bg-brand-blue text-white rounded-lg hover:bg-blue-800 transition-colors text-sm font-medium"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="name"
                        required
                        value={form.name}
                        onChange={handleChange}
                        placeholder="John Smith"
                        className="w-full border border-brand-border rounded-lg px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        name="email"
                        required
                        value={form.email}
                        onChange={handleChange}
                        placeholder="john@company.com"
                        className="w-full border border-brand-border rounded-lg px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Company Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="company"
                        required
                        value={form.company}
                        onChange={handleChange}
                        placeholder="Acme Corp"
                        className="w-full border border-brand-border rounded-lg px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        name="phone"
                        value={form.phone}
                        onChange={handleChange}
                        placeholder="+1 (555) 000-0000"
                        className="w-full border border-brand-border rounded-lg px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Subject <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="subject"
                      required
                      value={form.subject}
                      onChange={handleChange}
                      className="w-full border border-brand-border rounded-lg px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent bg-white"
                    >
                      <option value="">Select a subject…</option>
                      <option value="quote">Request a Quote</option>
                      <option value="custom">Custom Packaging Inquiry</option>
                      <option value="order">Order Support</option>
                      <option value="samples">Request Samples</option>
                      <option value="partnership">Partnership Opportunity</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Message <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      name="message"
                      required
                      rows={5}
                      value={form.message}
                      onChange={handleChange}
                      placeholder="Tell us about your packaging needs, order size, or any questions you have…"
                      className="w-full border border-brand-border rounded-lg px-4 py-2.5 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand-blue focus:border-transparent resize-none"
                    />
                  </div>

                  {submitError && (
                    <p className="text-sm text-red-600">{submitError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto px-8 py-3 bg-brand-blue text-white font-semibold rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-60"
                  >
                    {submitting ? 'Sending...' : 'Send Message'}
                  </button>
                </form>
              )}
            </div>

            {/* Side info */}
            <div className="space-y-6">
              {/* Response time */}
              <div className="bg-white rounded-xl border border-brand-border p-6">
                <h3 className="font-semibold text-gray-900 mb-3">What to Expect</h3>
                <ul className="space-y-3 text-sm text-gray-600">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 bg-green-100 text-green-600 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">1</span>
                    We acknowledge your inquiry within <strong className="text-gray-800">2 hours</strong> during business hours.
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 bg-green-100 text-green-600 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">2</span>
                    A dedicated account manager reviews your requirements.
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 bg-green-100 text-green-600 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">3</span>
                    Receive a tailored quote or product recommendation within <strong className="text-gray-800">24 hours</strong>.
                  </li>
                </ul>
              </div>

              {/* Direct sales contact */}
              <div className="bg-brand-blue rounded-xl p-6 text-white">
                <h3 className="font-semibold mb-1">Direct Sales Line</h3>
                <p className="text-blue-200 text-sm mb-4">
                  Prefer to talk? Our sales team is available {hours}.
                </p>
                <a
                  href={`tel:${phone.replace(/\D/g, '')}`}
                  className="flex items-center gap-2 font-bold text-lg hover:text-brand-orange transition-colors"
                >
                  <Phone className="w-5 h-5" />
                  {phone}
                </a>
                <a
                  href={`mailto:${email}`}
                  className="flex items-center gap-2 text-blue-200 hover:text-white transition-colors mt-2 text-sm"
                >
                  <Mail className="w-4 h-4" />
                  {email}
                </a>
              </div>

              {/* Social */}
              <div className="bg-white rounded-xl border border-brand-border p-6">
                <h3 className="font-semibold text-gray-900 mb-3">Follow Us</h3>
                <div className="flex gap-3">
                  {[
                    { icon: Facebook, label: 'Facebook', href: settings?.socialFacebook || '#' },
                    { icon: Instagram, label: 'Instagram', href: settings?.socialInstagram || '#' },
                    { icon: Linkedin, label: 'LinkedIn', href: settings?.socialLinkedin || '#' },
                  ].map(({ icon: Icon, label, href }) => (
                    <a
                      key={label}
                      href={href}
                      aria-label={label}
                      className="w-10 h-10 rounded-lg bg-brand-bg border border-brand-border flex items-center justify-center text-gray-500 hover:text-brand-blue hover:border-brand-blue transition-colors"
                    >
                      <Icon className="w-4 h-4" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-white py-12 md:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">
              Frequently Asked Questions
            </h2>
            <p className="text-gray-500">
              Quick answers to common questions from our B2B clients.
            </p>
          </div>
          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="border border-brand-border rounded-xl overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full flex items-center justify-between px-6 py-4 text-left bg-white hover:bg-brand-bg transition-colors"
                >
                  <span className="font-medium text-gray-900 pr-4">{faq.question}</span>
                  {openFaq === idx ? (
                    <ChevronUp className="w-5 h-5 text-gray-400 flex-shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-gray-400 flex-shrink-0" />
                  )}
                </button>
                {openFaq === idx && (
                  <div className="px-6 pb-5 bg-white">
                    <p className="text-gray-600 text-sm leading-relaxed">{faq.answer}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
