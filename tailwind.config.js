/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        raised: v('raised'),
        line: v('line'),
        pick: v('pick'),
        ink: v('ink'),
        silver: v('silver'),
        dim: v('dim'),
        primary: v('primary'),
        'on-primary': v('on-primary'),
        accent: v('accent'),
        good: v('good'),
        danger: v('danger'),
        warn: v('warn'),
      },
      // Readable minimums: body text 14px with generous line spacing.
      fontSize: {
        xs: ['13px', { lineHeight: '1.5' }],
        sm: ['14px', { lineHeight: '1.6' }],
        base: ['17px', { lineHeight: '1.5' }],
        // The whole app uses one short scale: 12 · 13 · 14 · 15 · 17 · 22 · 28 (bigger only for hero numbers).
        lg: ['17px', { lineHeight: '1.4' }],
        xl: ['22px', { lineHeight: '1.25' }],
        '2xl': ['22px', { lineHeight: '1.25' }],
        '3xl': ['28px', { lineHeight: '1.15' }],
      },
      // Heavier weights (variable font): text reads bolder and more modern.
      fontWeight: { normal: '400', medium: '500', semibold: '600', bold: '700', extrabold: '800' },
      // One set of corners: 14 for controls and tiles, 20 for cards.
      borderRadius: { '2xl': '14px', '3xl': '20px' },
      fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', '"SF Pro Text"', '"Inter"', '"Segoe UI"', 'Roboto', 'system-ui', 'sans-serif'] },
      keyframes: {
        'fade-up': { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
        confetti: {
          '0%': { transform: 'translate(0,0) rotate(0)', opacity: 1 },
          '100%': { transform: 'translate(var(--dx), 70vh) rotate(var(--rot))', opacity: 0 },
        },
        dash: { from: { strokeDashoffset: '400' }, to: { strokeDashoffset: '0' } },
        pop: { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.06)' }, '100%': { transform: 'scale(1)' } },
      },
      animation: {
        // 'backwards', not 'both': a transform left on a page would trap fixed pop-ups (like the voice panel) inside it.
        'fade-up': 'fade-up .35s cubic-bezier(.2,.8,.2,1) backwards',
        'sheet-up': 'sheet-up .34s cubic-bezier(.2,.8,.2,1) both',
        fade: 'fade .2s both',
        pop: 'pop .45s cubic-bezier(.2,.8,.2,1)',
      },
    },
  },
  plugins: [],
};
