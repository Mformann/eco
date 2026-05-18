import { Link } from 'react-router-dom';
import {
  Award,
  Truck,
  Leaf,
  Users,
  Lightbulb,
  Globe,
  CheckCircle,
  ArrowRight,
} from 'lucide-react';
import { useStoreSettings } from '../context/StoreSettingsContext';
import usePageTitle from '../hooks/usePageTitle';

function safeParse(str, fallback = []) {
  try { return JSON.parse(str); } catch { return fallback; }
}

const defaultStats = [
  { label: 'Years in Business', value: '15+' },
  { label: 'Products Available', value: '200+' },
  { label: 'Business Clients', value: '5,000+' },
  { label: 'Countries Served', value: '30+' },
];

const DEFAULT_TAGLINE = 'Trusted by thousands of businesses worldwide, we have been delivering premium packaging solutions since 2010 — built on quality, speed, and lasting partnerships.';

const DEFAULT_MISSION = 'PackCatalog started with a simple idea: businesses deserve a reliable, transparent packaging partner — one that offers a wide catalog, fair pricing, and the kind of service that keeps supply chains moving.\n\nToday we supply corrugated boxes, mailer bags, protective foam, custom-printed packaging, and more to manufacturers, retailers, and logistics providers across 30+ countries. Every order is backed by our quality guarantee and dedicated account support.';

const values = [
  {
    icon: Award,
    title: 'Quality Assurance',
    description:
      'Every product meets ISO 9001 standards. We conduct rigorous quality checks before shipping to ensure your packaging performs as expected.',
  },
  {
    icon: Truck,
    title: 'Fast Delivery',
    description:
      'With strategically located fulfillment centers, we guarantee rapid dispatch and reliable delivery to businesses worldwide.',
  },
  {
    icon: Leaf,
    title: 'Sustainability',
    description:
      'We are committed to eco-friendly packaging solutions — minimizing waste, using recycled materials, and reducing our carbon footprint.',
  },
  {
    icon: Users,
    title: 'Customer First',
    description:
      'Dedicated account managers and responsive support ensure you get the right solution, every time, without friction.',
  },
  {
    icon: Lightbulb,
    title: 'Innovation',
    description:
      'Our R&D team continuously develops new packaging formats and materials, keeping your business ahead of the competition.',
  },
  {
    icon: Globe,
    title: 'Global Reach',
    description:
      'From Chicago to Cologne, we fulfill orders in 30+ countries with consistent quality and competitive pricing.',
  },
];

const defaultTeam = [
  {
    name: 'Michael D. Carter',
    title: 'Chief Executive Officer',
    initials: 'MC',
    bio: 'Over 20 years leading packaging companies across North America and Europe.',
  },
  {
    name: 'Sarah J. Nguyen',
    title: 'VP of Sales',
    initials: 'SN',
    bio: 'Passionate about building long-term client relationships and B2B growth strategies.',
  },
  {
    name: 'Robert A. Patel',
    title: 'Head of Operations',
    initials: 'RP',
    bio: 'Logistics expert who has streamlined fulfillment across 5 global distribution hubs.',
  },
  {
    name: 'Emily T. Larson',
    title: 'Lead Product Designer',
    initials: 'EL',
    bio: 'Award-winning designer focused on functional, sustainable, and beautiful packaging.',
  },
];

const milestones = [
  { year: '2010', event: 'PackCatalog founded in Chicago, IL with a focus on corrugated packaging.' },
  { year: '2013', event: 'Expanded product catalog to 100+ SKUs and opened first regional warehouse.' },
  { year: '2016', event: 'Launched online B2B ordering portal, serving 1,000+ business clients.' },
  { year: '2019', event: 'Achieved ISO 9001 certification and introduced eco-friendly product line.' },
  { year: '2022', event: 'Reached 30 countries served and surpassed 5,000 active client accounts.' },
  { year: '2024', event: 'Launched next-gen catalog platform with real-time inventory and quoting.' },
];

export default function About() {
  usePageTitle('About');
  const { settings } = useStoreSettings();

  const tagline = settings?.tagline || DEFAULT_TAGLINE;
  const missionText = settings?.aboutMission || DEFAULT_MISSION;
  const missionParagraphs = missionText.split('\n\n').filter(Boolean);
  const stats = (settings?.aboutStats ? safeParse(settings.aboutStats, null) : null) || defaultStats;
  const team = (settings?.teamMembers ? safeParse(settings.teamMembers, null) : null) || defaultTeam;

  return (
    <div className="bg-brand-bg">
      {/* Hero */}
      <section className="bg-gradient-to-br from-brand-blue to-blue-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
          <span className="inline-block bg-brand-orange text-white text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wide mb-4">
            Our Story
          </span>
          <h1 className="text-4xl md:text-5xl font-bold mb-4 leading-tight">
            About PackCatalog
          </h1>
          <p className="text-blue-200 text-lg max-w-2xl">
            {tagline}
          </p>
        </div>
      </section>

      {/* Mission & Stats */}
      <section className="py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Mission text */}
            <div>
              <h2 className="text-3xl font-bold text-gray-900 mb-4">
                Built for Business, Powered by Partnership
              </h2>
              {missionParagraphs.map((para, i) => (
                <p key={i} className={`text-gray-600 leading-relaxed ${i < missionParagraphs.length - 1 ? 'mb-4' : 'mb-6'}`}>
                  {para}
                </p>
              ))}
              <ul className="space-y-2">
                {[
                  'ISO 9001 certified operations',
                  'Same-day dispatch on in-stock items',
                  'Custom branding & private label available',
                  'Dedicated B2B account manager for every client',
                ].map((point) => (
                  <li key={point} className="flex items-center gap-2 text-gray-700">
                    <CheckCircle className="w-5 h-5 text-brand-orange flex-shrink-0" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-2 gap-6">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white rounded-xl border border-brand-border p-6 text-center shadow-sm"
                >
                  <p className="text-4xl font-bold text-brand-blue mb-1">{stat.value}</p>
                  <p className="text-gray-500 text-sm">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Core Values */}
      <section className="bg-white py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Our Core Values</h2>
            <p className="text-gray-500 max-w-xl mx-auto">
              These principles guide every decision we make — from product development
              to customer service.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {values.map((value) => {
              const Icon = value.icon;
              return (
                <div
                  key={value.title}
                  className="bg-brand-bg rounded-xl border border-brand-border p-6 hover:shadow-md transition-all"
                >
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5 text-brand-blue" />
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-2">{value.title}</h3>
                  <p className="text-gray-500 text-sm leading-relaxed">{value.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Our Journey</h2>
            <p className="text-gray-500 max-w-xl mx-auto">
              From a small Chicago warehouse to a global packaging platform.
            </p>
          </div>
          <div className="relative">
            {/* Vertical line */}
            <div className="absolute left-1/2 transform -translate-x-px top-0 bottom-0 w-0.5 bg-brand-border hidden md:block" />
            <div className="space-y-8">
              {milestones.map((m, idx) => (
                <div
                  key={m.year}
                  className={`flex flex-col md:flex-row items-start md:items-center gap-4 md:gap-8 ${
                    idx % 2 === 0 ? 'md:flex-row' : 'md:flex-row-reverse'
                  }`}
                >
                  <div
                    className={`flex-1 ${
                      idx % 2 === 0 ? 'md:text-right' : 'md:text-left'
                    }`}
                  >
                    <div className="bg-white rounded-xl border border-brand-border p-5 shadow-sm inline-block max-w-sm">
                      <p className="text-gray-700 text-sm leading-relaxed">{m.event}</p>
                    </div>
                  </div>
                  {/* Center dot */}
                  <div className="hidden md:flex w-10 h-10 rounded-full bg-brand-blue text-white text-sm font-bold items-center justify-center flex-shrink-0 z-10 shadow">
                    {m.year.slice(2)}
                  </div>
                  <div className="flex-1">
                    <span className="md:hidden inline-block bg-brand-blue text-white text-xs font-semibold px-2 py-1 rounded mb-1">
                      {m.year}
                    </span>
                    <p className="hidden md:block text-brand-blue font-bold text-lg">{m.year}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="bg-white py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Meet the Team</h2>
            <p className="text-gray-500 max-w-xl mx-auto">
              A passionate group of packaging and logistics experts dedicated to your success.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {team.map((member) => (
              <div
                key={member.name}
                className="bg-brand-bg rounded-xl border border-brand-border p-6 text-center hover:shadow-md transition-all"
              >
                {/* Avatar */}
                <div className="w-16 h-16 rounded-full bg-brand-blue text-white flex items-center justify-center text-xl font-bold mx-auto mb-4">
                  {member.initials}
                </div>
                <h3 className="font-semibold text-gray-900">{member.name}</h3>
                <p className="text-brand-orange text-sm font-medium mb-2">{member.title}</p>
                <p className="text-gray-500 text-sm leading-relaxed">{member.bio}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-r from-brand-orange to-orange-600 rounded-2xl p-10 md:p-14 text-white text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-3">
              Ready to Work With Us?
            </h2>
            <p className="text-orange-100 text-lg mb-8 max-w-xl mx-auto">
              Get in touch with our sales team and discover the right packaging
              solution for your business.
            </p>
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-8 py-3 bg-white text-orange-600 font-semibold rounded-xl hover:bg-orange-50 transition-colors"
            >
              Contact Us <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
