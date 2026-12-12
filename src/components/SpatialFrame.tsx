import React from 'react';
import { cn } from '../lib/cn';

interface SpatialFrameProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  accent?: 'gold' | 'cyan' | 'slate';
  id?: string;
}

/**
 * Spatial OS HUD container with signature corner reticles (┌ ┐ └ ┘)
 * modeled directly after nexus-spatial-os-card-sm.mp4.
 */
export function SpatialFrame({
  children,
  className,
  innerClassName,
  accent = 'gold',
  id,
}: SpatialFrameProps) {
  const cornerColor =
    accent === 'gold'
      ? 'border-amber-400/80'
      : accent === 'cyan'
        ? 'border-cyan-400/70'
        : 'border-slate-500/60';

  return (
    <div id={id} className={cn('relative p-1.5 sm:p-2', className)}>
      {/* Four precision HUD corner brackets */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-0 left-0 size-4 border-t-2 border-l-2 rounded-tl-[2px]',
          cornerColor
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-0 right-0 size-4 border-t-2 border-r-2 rounded-tr-[2px]',
          cornerColor
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bottom-0 left-0 size-4 border-b-2 border-l-2 rounded-bl-[2px]',
          cornerColor
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bottom-0 right-0 size-4 border-b-2 border-r-2 rounded-br-[2px]',
          cornerColor
        )}
      />

      <div
        className={cn(
          'relative rounded-lg border border-slate-800/90 bg-[#070d1c]/90 shadow-2xl',
          innerClassName
        )}
      >
        {children}
      </div>
    </div>
  );
}
