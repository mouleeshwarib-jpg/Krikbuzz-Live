import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        stadium: {
          bg: '#070b14',
          surface: '#0e1525',
          card: '#131c31',
          border: '#1f2b47',
        },
        accent: {
          neon: '#22c55e',
          bright: '#4ade80',
          glow: 'rgba(34, 197, 94, 0.2)',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
