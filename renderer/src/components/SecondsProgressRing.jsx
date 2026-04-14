import React from 'react';

export function SecondsProgressRing({
  progress,
  size = 20,
  strokeWidth = 2.5,
  trackColor = 'rgba(148, 163, 184, 0.35)',
  progressColor = 'rgba(56, 189, 248, 0.95)',
  variant = 'dots',
  dots = 12,
  dotRadius = 1.15,
  inset = 2,
  colorMode = 'solid',
  hueStart = 200,
  hueRange = 160,
  inactiveAlpha = 0.22,
  showBackground = true,
  showGlow = true,
  className = '',
  title = 'Seconds progress',
}) {
  const clamped = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const baseR = (size - strokeWidth) / 2;
  // Pull the stroke inward slightly to avoid edge clipping/aliasing.
  const ringR = Math.max(0, baseR - Math.max(0, inset));
  const ringC = 2 * Math.PI * ringR;
  const dashOffset = ringC * (1 - clamped);

  const dotCount = Math.max(3, Math.floor(Number.isFinite(dots) ? dots : 12));
  const litDots = Math.min(dotCount, Math.max(0, Math.floor(clamped * dotCount + 1e-6)));
  const orbitR = Math.max(0, baseR - inset);

  // we need to give sixe as this to show in center element.style { width: 46px; height: 47px;}
  return (
    <span
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      title={title}
    >
      {showBackground ? (
        <span className="absolute inset-0 rounded-full bg-slate-900/60 ring-1 ring-white/10" />
      ) : null}
      <svg className="relative" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {variant === 'ring' ? (
          <>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={ringR}
              fill="none"
              stroke={trackColor}
              strokeWidth={strokeWidth}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={ringR}
              fill="none"
              stroke={progressColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 250ms linear' }}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </>
        ) : (
          <>
            {Array.from({ length: dotCount }).map((_, i) => {
              const angle = (i / dotCount) * 2 * Math.PI - Math.PI / 2;
              const cx = size / 2 + Math.cos(angle) * orbitR;
              const cy = size / 2 + Math.sin(angle) * orbitR;
              const active = i < litDots;
              const hue = hueStart + (i / Math.max(1, dotCount)) * hueRange;
              const dotOn = colorMode === 'rainbow' ? `hsla(${hue}, 92%, 60%, 1)` : progressColor;
              const dotOff = colorMode === 'rainbow' ? `hsla(${hue}, 70%, 58%, ${inactiveAlpha})` : trackColor;
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={dotRadius}
                  fill={active ? dotOn : dotOff}
                  style={{ transition: 'fill 250ms linear' }}
                />
              );
            })}
          </>
        )}
      </svg>
      {showGlow ? <span className="absolute inset-0 rounded-full shadow-[0_0_10px_rgba(56,189,248,0.25)]" /> : null}
    </span>
  );
}

