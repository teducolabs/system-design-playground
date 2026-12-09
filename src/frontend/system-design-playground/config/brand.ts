/**
 * Single source of truth for SysLab brand identity in the frontend.
 * index.html and public/site.webmanifest cannot import this module: keep them in step when a value changes
 * (see docs/BRANDING.md).
 */

/** Public site URL without a trailing slash. Set per environment via VITE_PUBLIC_SITE_URL. */
const siteUrl = (import.meta.env.VITE_PUBLIC_SITE_URL || 'https://syslab.tedu.com.vn').replace(/\/+$/, '');

export const BRAND = {
  name: 'SysLab',
  fullName: 'SysLab by TEDU',
  parent: 'TEDU',
  tagline: 'Explore. Experiment. Engineer.',
  description:
    'A free engineering playground for developers to explore, experiment with, and learn system design, software architecture, and engineering concepts.',
  siteUrl,
  assets: {
    /** Full logo (mark + wordmark + tagline) on brand navy */
    logo: '/brand/syslab-logo.png',
    /** Flask mark only, on brand navy */
    icon: '/brand/syslab-icon-192.png',
  },
  colors: {
    navy: '#07152F',
    blue: '#2563EB',
    cyan: '#06B6D4',
    purple: '#8B5CF6',
    white: '#FFFFFF',
  },
} as const;

/** Browser tab title for a page: "Projects · SysLab". Without a page name, the full brand name and tagline. */
export const pageTitle = (page?: string): string =>
  page ? `${page} · ${BRAND.name}` : `${BRAND.fullName} · ${BRAND.tagline}`;
