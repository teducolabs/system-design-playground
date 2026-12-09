import React from 'react';
import { BRAND } from '../config/brand';

interface BrandMarkProps {
  /** Tailwind size classes for the square mark */
  className?: string;
}

/** SysLab flask mark (icon-only logo). Decorative when placed next to the wordmark. */
export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-7 h-7' }) => (
  <img src={BRAND.assets.icon} alt="" aria-hidden="true" className={`${className} rounded-lg shrink-0`} draggable={false} />
);

interface BrandWordmarkProps {
  className?: string;
}

/**
 * "SysLab" wordmark for light surfaces: "Sys" in ink, "Lab" in the blue→purple brand gradient
 * (cyan is reserved for dark surfaces; it is too light to read on white).
 */
export const BrandWordmark: React.FC<BrandWordmarkProps> = ({ className = 'text-[15px]' }) => (
  <span className={`${className} font-bold tracking-tight text-ink`}>
    Sys
    <span className="bg-gradient-to-r from-brand-blue to-brand-purple bg-clip-text text-transparent">Lab</span>
  </span>
);
