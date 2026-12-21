export default {
  content: ['./index.html', './admin/index.html', './judge/index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#f6f1e6',
        ink: '#1d2b26',
        brand: {
          50: '#ecf7f2', 100: '#d2ece1', 200: '#a6d9c3', 300: '#72bf9f', 400: '#3f9f7b',
          500: '#238263', 600: '#17684f', 700: '#0f5340', 800: '#0b4233', 900: '#08332a',
        },
        gold: { 100: '#f8edd2', 400: '#d4a64a', 500: '#b8872f', 600: '#9a6d22' },
      },
      fontFamily: {
        sans: ['"Noto Sans Malayalam"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        serif: ['"Noto Serif Malayalam"', '"Noto Sans Malayalam"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
