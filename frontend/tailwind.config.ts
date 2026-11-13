import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Config } from 'tailwindcss';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const config: Config = {
  darkMode: 'class',
  content: [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'src/**/*.{ts,tsx}'),
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['var(--font-display)'],
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      colors: {
        brand: {
          DEFAULT: 'var(--accent-primary)',
          hover: 'var(--accent-primary-hover)',
          fg: 'var(--accent-fg)',
        },
        ink: {
          DEFAULT: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        surface: {
          DEFAULT: 'var(--bg-surface)',
          elevated: 'var(--bg-elevated)',
          secondary: 'var(--bg-app)',
          tertiary: 'var(--bg-subtle)',
        },
        border: {
          subtle: 'var(--border-subtle)',
          default: 'var(--border-subtle)',
          DEFAULT: 'var(--border-default)',
          strong: 'var(--border-default)',
          focus: 'var(--border-strong)',
        },
        success: {
          DEFAULT: 'var(--status-published-text)',
          bg: 'var(--status-published-bg)',
        },
        warning: {
          DEFAULT: 'var(--status-review-text)',
          bg: 'var(--status-review-bg)',
        },
        info: {
          DEFAULT: 'var(--status-draft-text)',
          bg: 'var(--status-draft-bg)',
        },
        danger: {
          DEFAULT: 'var(--danger)',
          bg: 'var(--danger-bg)',
          border: 'var(--danger-border)',
        },
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        sm: 'var(--shadow-sm)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        xl: 'var(--shadow-xl)',
      },
    },
  },
  plugins: [],
};

export default config;
