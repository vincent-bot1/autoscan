/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';

interface RadialTachometerProps {
  rpm: number;
  maxRpm?: number;
  redlineRpm?: number;
  size?: number;
}

export const RadialTachometer: React.FC<RadialTachometerProps> = ({
  rpm,
  maxRpm = 7000,
  redlineRpm = 6000,
  size = 280,
}) => {
  const clampedRpm = Math.max(0, Math.min(maxRpm, rpm));
  const ratio = clampedRpm / maxRpm;

  // Arc angles: from -210° to 30° (240° sweep)
  const startAngle = -210;
  const sweepAngle = 240;
  const currentAngle = startAngle + ratio * sweepAngle;

  const center = size / 2;
  const radius = size * 0.38;

  // Generate radial tick marks
  const ticks = useMemo(() => {
    const list: Array<{ x1: number; y1: number; x2: number; y2: number; label?: string; isRedline: boolean; isMajor: boolean; textX: number; textY: number }> = [];
    const step = 500;
    const totalSteps = maxRpm / step;

    for (let i = 0; i <= totalSteps; i++) {
      const val = i * step;
      const tRatio = val / maxRpm;
      const angleDeg = startAngle + tRatio * sweepAngle;
      const angleRad = (angleDeg * Math.PI) / 180;
      const isMajor = i % 2 === 0;
      const isRedline = val >= redlineRpm;

      const rOuter = radius + 4;
      const rInner = radius - (isMajor ? 12 : 6);

      const x1 = center + rOuter * Math.cos(angleRad);
      const y1 = center + rOuter * Math.sin(angleRad);
      const x2 = center + rInner * Math.cos(angleRad);
      const y2 = center + rInner * Math.sin(angleRad);

      const rText = radius - 24;
      const textX = center + rText * Math.cos(angleRad);
      const textY = center + rText * Math.sin(angleRad) + 4;

      list.push({
        x1,
        y1,
        x2,
        y2,
        label: isMajor ? `${val / 1000}` : undefined,
        isRedline,
        isMajor,
        textX,
        textY,
      });
    }
    return list;
  }, [maxRpm, redlineRpm, size, center, radius, startAngle, sweepAngle]);

  const isRedlining = rpm >= redlineRpm;
  const needleLength = radius - 6;

  return (
    <div className="relative flex flex-col items-center justify-center select-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="overflow-visible">
        <defs>
          <radialGradient id="tachoBezel" cx="50%" cy="50%" r="50%">
            <stop offset="60%" stopColor="#0f172a" stopOpacity="0.8" />
            <stop offset="90%" stopColor="#0b0f19" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#070a10" stopOpacity="1" />
          </radialGradient>
          <linearGradient id="redlineGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#b91c1c" />
          </linearGradient>
          <filter id="needleGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Concentric Gauge Bezel */}
        <circle cx={center} cy={center} r={radius + 24} fill="#060911" stroke="rgba(255,255,255,0.06)" strokeWidth="1.5" />
        <circle cx={center} cy={center} r={radius + 18} fill="url(#tachoBezel)" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
        <circle cx={center} cy={center} r={radius + 14} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.75" />

        {/* Dial Background Arc Track */}
        <path
          d={`M ${center + radius * Math.cos((startAngle * Math.PI) / 180)} ${center + radius * Math.sin((startAngle * Math.PI) / 180)} A ${radius} ${radius} 0 1 1 ${center + radius * Math.cos(((startAngle + sweepAngle) * Math.PI) / 180)} ${center + radius * Math.sin(((startAngle + sweepAngle) * Math.PI) / 180)}`}
          fill="none"
          stroke="#1e293b"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Redline Highlight Arc */}
        <path
          d={`M ${center + radius * Math.cos(((startAngle + (redlineRpm / maxRpm) * sweepAngle) * Math.PI) / 180)} ${center + radius * Math.sin(((startAngle + (redlineRpm / maxRpm) * sweepAngle) * Math.PI) / 180)} A ${radius} ${radius} 0 0 1 ${center + radius * Math.cos(((startAngle + sweepAngle) * Math.PI) / 180)} ${center + radius * Math.sin(((startAngle + sweepAngle) * Math.PI) / 180)}`}
          fill="none"
          stroke="url(#redlineGradient)"
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Precision Graduation Ticks */}
        {ticks.map((t, idx) => (
          <g key={idx}>
            <line
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isRedline ? '#ef4444' : t.isMajor ? '#f1f5f9' : '#475569'}
              strokeWidth={t.isMajor ? 2 : 1}
            />
            {t.label && (
              <text
                x={t.textX}
                y={t.textY}
                textAnchor="middle"
                fill={t.isRedline ? '#f87171' : '#94a3b8'}
                fontSize="11"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {t.label}
              </text>
            )}
          </g>
        ))}

        {/* Needle with Inertial CSS Smoothing */}
        <g
          style={{
            transformOrigin: `${center}px ${center}px`,
            transform: `rotate(${currentAngle}deg)`,
            transition: 'transform 0.16s cubic-bezier(0.18, 0.89, 0.32, 1.15)',
          }}
        >
          {/* Main Needle Blade */}
          <line
            x1={center}
            y1={center}
            x2={center + needleLength}
            y2={center}
            stroke={isRedlining ? '#ef4444' : '#06b6d4'}
            strokeWidth="2.5"
            strokeLinecap="round"
            filter="url(#needleGlow)"
          />

          {/* Needle Counterbalance */}
          <line
            x1={center}
            y1={center}
            x2={center - 16}
            y2={center}
            stroke="#334155"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>

        {/* Center Metallic Hub */}
        <circle cx={center} cy={center} r="14" fill="#0f172a" stroke="#334155" strokeWidth="2" />
        <circle
          cx={center}
          cy={center}
          r="5"
          fill={isRedlining ? '#ef4444' : '#06b6d4'}
          className="transition-colors duration-200"
        />
      </svg>

      {/* Central Numerical Display */}
      <div className="absolute bottom-7 flex flex-col items-center">
        <div
          className={`text-2xl font-black tracking-tight font-mono tabular-nums transition-colors duration-200 ${
            isRedlining ? 'text-red-400' : 'text-slate-100'
          }`}
        >
          {rpm.toLocaleString()}
        </div>
        <div className="text-[10px] tracking-wider uppercase font-semibold text-slate-500 font-mono">
          RPM &bull; PID 010C
        </div>
      </div>
    </div>
  );
};
