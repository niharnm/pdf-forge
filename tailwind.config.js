/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#08080b',
          900: '#0b0b0f',
          850: '#101015',
          800: '#15151c',
          700: '#1d1d27',
          600: '#272733',
          500: '#3a3a48',
          400: '#5a5a6b',
          300: '#8a8a9a',
          200: '#b8b8c6',
          100: '#e6e6ee',
        },
        forge: {
          DEFAULT: '#ff6b3d',
          dark: '#e2521f',
          soft: '#ff8a63',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        panel: '0 8px 40px -8px rgba(0,0,0,0.6)',
      },
    },
  },
  plugins: [],
}
