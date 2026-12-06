'use client';

import type { DiagnosisDimension } from '@/lib/types';

interface RadarChartProps {
  dimensions: DiagnosisDimension[];
  size?: number;
}

export default function RadarChart({ dimensions, size = 280 }: RadarChartProps) {
  const center = size / 2;
  const maxRadius = size * 0.34;
  const levels = [25, 50, 75, 100];
  const count = dimensions.length || 6;

  const getPoint = (index: number, valuePercent: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const radius = (Math.max(0, Math.min(100, valuePercent)) / 100) * maxRadius;
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
    };
  };

  const polygonPoints = dimensions
    .map((dim, idx) => {
      const pt = getPoint(idx, dim.score);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label="提示词六维诊断雷达图"
        className="overflow-visible select-none"
      >
        {/* Concentric grid polygons */}
        {levels.map((lvl) => {
          const ringPoints = Array.from({ length: count }, (_, idx) => {
            const pt = getPoint(idx, lvl);
            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={lvl}
              points={ringPoints}
              fill="none"
              className="stroke-zinc-200 dark:stroke-zinc-800"
              strokeWidth={1}
            />
          );
        })}

        {/* Axis lines */}
        {dimensions.map((dim, idx) => {
          const outer = getPoint(idx, 100);
          return (
            <line
              key={dim.key}
              x1={center}
              y1={center}
              x2={outer.x}
              y2={outer.y}
              className="stroke-zinc-200 dark:stroke-zinc-800"
              strokeWidth={1}
            />
          );
        })}

        {/* Data polygon */}
        <polygon
          points={polygonPoints}
          className="fill-violet-500/18 stroke-violet-600 dark:fill-violet-400/20 dark:stroke-violet-400"
          strokeWidth={2}
        />

        {/* Vertex dots */}
        {dimensions.map((dim, idx) => {
          const pt = getPoint(idx, dim.score);
          return (
            <circle
              key={dim.key}
              cx={pt.x}
              cy={pt.y}
              r={3.5}
              className="fill-violet-600 dark:fill-violet-400"
            />
          );
        })}

        {/* Axis Labels */}
        {dimensions.map((dim, idx) => {
          const labelPt = getPoint(idx, 128);
          return (
            <text
              key={dim.key}
              x={labelPt.x}
              y={labelPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-zinc-700 dark:fill-zinc-300 text-[11px] font-medium"
            >
              {dim.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
