/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        coal: '#0d0f12',
        slate: { panel: '#181c24', edge: '#2e3442', raised: '#212633' },
        brass: '#d4a359',
        empire: '#b84438',
        alliance: '#388265',
        warn: '#d97724',
        parchment: '#e8dcc0',
        ash: '#8b909c',
      },
      fontFamily: {
        display: ['"Palatino Linotype"', 'Palatino', '"Book Antiqua"', 'Georgia', 'serif'],
        mono: ['ui-monospace', '"Cascadia Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      screens: { tab: '900px', desk: '1281px' },
    },
  },
  plugins: [],
};
