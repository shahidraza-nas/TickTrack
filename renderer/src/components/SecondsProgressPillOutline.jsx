import React, { useMemo } from 'react';

export function SecondsProgressPillOutline({
  progress,
  className = '',
  title = 'Seconds progress',
  trackColor = 'rgba(148, 163, 184, 0.30)',
  progressColor = 'rgba(56, 189, 248, 0.95)',
  strokeWidth = 1.35,
  dot = 0.55,
  gap = 1.75,
  cursorDot = 1.15,
}) {
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;

  const dashTrack = useMemo(() => `${dot} ${gap}`, [dot, gap]);
  const dashCursor = useMemo(() => `${cursorDot} 100`, [cursorDot]);

  // Keep the stroke fully inside the pill so it looks crisp.
  const inset = strokeWidth / 2;
  const w = 100 - strokeWidth;
  const h = 32 - strokeWidth;
  const dashOffset = -clamped * 100;

  return (
    <span className={`pointer-events-none absolute inset-0 ${className}`} title={title} aria-hidden="true">
      <svg className="h-full w-full" viewBox="0 0 100 32" preserveAspectRatio="none">
        <rect
          x={inset}
          y={inset}
          width={w}
          height={h}
          rx="999"
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
          pathLength="100"
          strokeDasharray={dashTrack}
          strokeLinecap="round"
        />
        <rect
          x={inset}
          y={inset}
          width={w}
          height={h}
          rx="999"
          fill="none"
          stroke={progressColor}
          strokeWidth={strokeWidth + 0.15}
          pathLength="100"
          strokeDasharray={dashCursor}
          strokeLinecap="round"
          strokeDashoffset={dashOffset}
          style={{
            transition: 'stroke-dashoffset 250ms linear',
            filter: 'drop-shadow(0 0 6px rgba(56,189,248,0.22))',
          }}
        />
      </svg>
    </span>
  );
}

