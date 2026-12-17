/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        coal: '#120b06',
        slate: { panel: '#2a1c10', edge: '#6b4e2c', raised: '#3a2817' },
        brass: '#e8b04a',
        empire: '#ee5f4c',
        alliance: '#34b98b',
        warn: '#f08a24',
        parchment: '#f2e8cf',
        ash: '#d2be96',
      },
      fontFamily: {
        sans: ['"BoI Icons"', '"Segoe UI"', 'system-ui', '-apple-system', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        display: ['"BoI Icons"', '"Palatino Linotype"', 'Palatino', '"Book Antiqua"', 'Georgia', 'serif'],
        mono: ['"BoI Icons"', 'ui-monospace', '"Cascadia Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      screens: { tab: '900px' },
    },
  },
  plugins: [
    // `desk:` follows the layout width, not the window: on a PC the UI is zoomed up, so a
    // 1920 px window has a tablet-sized layout and must look like the tablet (see main.tsx).
    ({ addVariant }) => addVariant('desk', ':where(html.desk) &'),
  ],
};
