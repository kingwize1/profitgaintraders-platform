import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatUsd(value: number, compact = false): string {
  if (compact) {
    if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
    if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatSignedUsd(value: number): string {
  const prefix = value >= 0 ? '+' : '-';
  return `${prefix}${formatUsd(Math.abs(value))}`;
}

export function formatPct(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toLocaleString('en-US', {
    maximumFractionDigits: 1,
  })}%`;
}
