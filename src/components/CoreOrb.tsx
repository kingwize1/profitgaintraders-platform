import React from 'react';

interface CoreOrbProps {
  statusLabel?: string;
  compact?: boolean;
}

/**
 * Spatial OS Core Orb modeled after nexus-spatial-os-card-sm.mp4.
 * Uses compositor-only transform/opacity animations and respects prefers-reduced-motion.
 */
export function CoreOrb({ statusLabel = 'PGT GARGANTUAN · LIVE ENGINE', compact = false }: CoreOrbProps) {
  const outerSize = compact ? 'size-16' : 'size-24 sm:size-28';
  const coreSize = compact ? 'size-10' : 'size-16 sm:size-20';

  return (
    <div className="flex flex-col items-center justify-center gap-2 select-none">
      <div className={`relative flex items-center justify-center ${outerSize}`}>
        {/* Outer precision orbital ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="orb-ring-slow absolute inset-0 size-full text-sky-400/50"
        >
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="18 8 4 8"
          />
          <circle cx="60" cy="4" r="2.2" fill="#e5c158" />
          <circle cx="116" cy="60" r="1.8" fill="#38bdf8" />
        </svg>

        {/* Inner counter-rotating reticle ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="orb-ring-reverse absolute inset-1.5 size-[calc(100%-12px)] text-amber-400/50"
        >
          <circle
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="28 16"
          />
        </svg>

        {/* Radial luminous core */}
        <div
          aria-hidden="true"
          className={`orb-core-pulse rounded-full border border-sky-300/30 ${coreSize}`}
          style={{
            background:
              'radial-gradient(circle at 42% 38%, rgba(224,242,254,0.95) 0%, rgba(56,189,248,0.65) 28%, rgba(29,78,216,0.45) 58%, rgba(3,7,18,0.95) 100%)',
          }}
        />
      </div>

      <span className="font-mono-num text-[10px] uppercase text-sky-300/90">
        {statusLabel}
      </span>
    </div>
  );
}
