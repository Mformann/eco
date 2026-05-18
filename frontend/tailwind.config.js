/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          blue: 'rgb(var(--theme-primary-rgb) / <alpha-value>)',
          orange: 'rgb(var(--theme-accent-rgb) / <alpha-value>)',
          bg: '#F9FAFB',
          textPrimary: '#111827',
          textSecondary: '#6B7280',
          border: '#E5E7EB',
        }
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] }
    }
  },
  plugins: []
}
