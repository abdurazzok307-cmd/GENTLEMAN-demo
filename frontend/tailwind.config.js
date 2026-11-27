const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class', // <html class="dark"> — set by src/telegram/telegram.js (applyTheme)
  theme: {
    extend: {
      // Semantic colour tokens — values live in src/styles/index.css and switch with the theme.
      colors: {
        canvas: token('canvas'), // page background (warm paper)
        surface: token('surface'), // cards, sheets
        muted: token('muted'), // secondary surfaces
        photo: token('photo'), // backdrop behind product images
        ink: token('ink'), // primary text
        sub: token('sub'), // secondary text
        line: token('line'), // borders
        primary: token('primary'), // main action colour
        'on-primary': token('on-primary'),
        brand: token('brand'), // deep navy from the brand, same in both themes
        gold: { DEFAULT: token('gold'), dark: token('gold-dark'), soft: token('gold-soft') },
        sale: token('sale'),
        danger: { DEFAULT: token('danger'), soft: token('danger-soft') },
        ok: { DEFAULT: token('ok'), soft: token('ok-soft') },
        warn: { DEFAULT: token('warn'), soft: token('warn-soft') },
      },
      fontFamily: {
        sans: ['"Manrope Variable"', 'Manrope', '"Segoe UI"', 'system-ui', '-apple-system', 'Roboto', 'Arial', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', '"Times New Roman"', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgb(20 22 28 / 0.04), 0 6px 20px -8px rgb(20 22 28 / 0.10)',
        lift: '0 14px 34px -14px rgb(20 22 28 / 0.28)',
        pop: '0 24px 60px -12px rgb(10 12 18 / 0.35)',
      },
      transitionTimingFunction: {
        soft: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
      },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        rise: { from: { opacity: 0, transform: 'translateY(16px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        'pop-in': { from: { opacity: 0, transform: 'translateY(10px) scale(.97)' }, to: { opacity: 1, transform: 'translateY(0) scale(1)' } },
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'slide-left': { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(0)' } },
        'drop-in': { from: { opacity: 0, transform: 'translateY(-10px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        shimmer: { from: { backgroundPosition: '200% 0' }, to: { backgroundPosition: '-200% 0' } },
        bump: { '0%,100%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.35)' } },
      },
      animation: {
        'fade-in': 'fade-in .25s ease-out both',
        rise: 'rise .55s cubic-bezier(0.22, 0.61, 0.36, 1) both',
        'pop-in': 'pop-in .28s cubic-bezier(0.22, 0.61, 0.36, 1) both',
        'sheet-up': 'sheet-up .34s cubic-bezier(0.22, 0.61, 0.36, 1) both',
        'slide-left': 'slide-left .3s cubic-bezier(0.22, 0.61, 0.36, 1) both',
        'drop-in': 'drop-in .25s cubic-bezier(0.22, 0.61, 0.36, 1) both',
        shimmer: 'shimmer 1.6s linear infinite',
        bump: 'bump .35s ease-out',
      },
    },
  },
  plugins: [],
};
