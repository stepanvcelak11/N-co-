/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        coal: '#0a0d13',
        slate: { panel: '#151b28', edge: '#2f3b55', raised: '#1e2739' },
        brass: '#e8b04a',
        empire: '#dc4a3b',
        alliance: '#2ea67d',
        warn: '#f08a24',
        parchment: '#f2e8cf',
        ash: '#9ba4b8',
      },
      fontFamily: {
        sans: ['"BoI Icons"', '"Segoe UI"', 'system-ui', '-apple-system', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        display: ['"BoI Icons"', '"Palatino Linotype"', 'Palatino', '"Book Antiqua"', 'Georgia', 'serif'],
        mono: ['"BoI Icons"', 'ui-monospace', '"Cascadia Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      screens: { tab: '900px', desk: '1281px' },
    },
  },
  plugins: [],
};
