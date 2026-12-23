import * as d3 from 'd3';
import { useState } from 'react';
import type { Translations } from '../i18n/translations';
import type { CityConfig, EdgeResidual, Locale } from '../types';

interface ScatterPlotProps {
  city: CityConfig;
  locale: Locale;
  t: Translations;
  edges: EdgeResidual[];
  overallScaleFactor: number;
}

export function ScatterPlot({
  city,
  locale,
  t,
  edges,
  overallScaleFactor,
}: ScatterPlotProps) {
  const [hovered, setHovered] = useState<EdgeResidual | null>(null);
  const nameById = new Map(city.landmarks.map((l) => [l.id, l.name[locale]]));

  const width = 480;
  const height = 340;
  const margin = { top: 20, right: 24, bottom: 44, left: 52 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const maxVal = Math.max(
    5,
    ...edges.map((e) => Math.max(e.trueKm, e.estimatedKm)),
  );
  const domainMax = Math.ceil(maxVal * 1.12);

  const xScale = d3.scaleLinear().domain([0, domainMax]).range([0, innerW]);
  const yScale = d3.scaleLinear().domain([0, domainMax]).range([innerH, 0]);
  const ticks = xScale.ticks(5);

  const scaleEndX = Math.min(domainMax, domainMax / Math.max(0.1, overallScaleFactor));
  const scaleEndY = scaleEndX * overallScaleFactor;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
        <div className="eyebrow">{t.scatterTitle}</div>
        <div style={{ fontSize: 11, color: 'var(--ink-muted)', display: 'flex', gap: 12 }}>
          <span>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#4c6f84', marginRight: 5 }} />
            {city.barrier.name[locale]}
          </span>
          <span>
            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#1a1b1e', marginRight: 5 }} />
            y = x
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', background: 'var(--bg-canvas)', border: '1px solid var(--rule)' }}
        role="img"
        aria-label={t.scatterTitle}
      >
        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {/* Grid lines */}
          {ticks.map((tk) => (
            <g key={tk}>
              <line
                x1={xScale(tk)}
                x2={xScale(tk)}
                y1={0}
                y2={innerH}
                stroke="#ece7dc"
                strokeWidth={1}
              />
              <line
                x1={0}
                x2={innerW}
                y1={yScale(tk)}
                y2={yScale(tk)}
                stroke="#ece7dc"
                strokeWidth={1}
              />
            </g>
          ))}

          {/* 1:1 Identity reference line */}
          <line
            x1={xScale(0)}
            y1={yScale(0)}
            x2={xScale(domainMax)}
            y2={yScale(domainMax)}
            stroke="#8a8d93"
            strokeDasharray="4,4"
            strokeWidth={1.2}
          />

          {/* Median scale slope line */}
          <line
            x1={xScale(0)}
            y1={yScale(0)}
            x2={xScale(scaleEndX)}
            y2={yScale(scaleEndY)}
            stroke="#b5523b"
            strokeOpacity={0.65}
            strokeWidth={1.4}
          />

          {/* Axes */}
          <line x1={0} x2={innerW} y1={innerH} y2={innerH} stroke="#1a1b1e" strokeWidth={1} />
          <line x1={0} x2={0} y1={0} y2={innerH} stroke="#1a1b1e" strokeWidth={1} />

          {ticks.map((tk) => (
            <g key={`lbl-${tk}`}>
              <text
                x={xScale(tk)}
                y={innerH + 16}
                textAnchor="middle"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
                fill="#5a5e66"
              >
                {tk}
              </text>
              <text
                x={-8}
                y={yScale(tk) + 3}
                textAnchor="end"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
                fill="#5a5e66"
              >
                {tk}
              </text>
            </g>
          ))}

          <text
            x={innerW / 2}
            y={innerH + 36}
            textAnchor="middle"
            fontSize={11}
            fill="#5a5e66"
          >
            {t.scatterXAxis}
          </text>
          <text
            x={-innerH / 2}
            y={-36}
            transform="rotate(-90)"
            textAnchor="middle"
            fontSize={11}
            fill="#5a5e66"
          >
            {t.scatterYAxis}
          </text>

          {/* Data points */}
          {edges.map((e) => {
            const isActive = hovered === e;
            return (
              <circle
                key={`${e.idA}-${e.idB}`}
                cx={xScale(e.trueKm)}
                cy={yScale(e.estimatedKm)}
                r={isActive ? 6.5 : 4.5}
                fill={e.isCrossBarrier ? '#4c6f84' : '#1a1b1e'}
                fillOpacity={isActive ? 1 : 0.78}
                stroke="#fdfcf9"
                strokeWidth={1.2}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHovered(e)}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}
        </g>
      </svg>

      <div style={{ minHeight: 24, marginTop: 8, fontSize: 12, color: 'var(--ink-secondary)' }} className="mono">
        {hovered ? (
          <span>
            {nameById.get(hovered.idA)} — {nameById.get(hovered.idB)} ·{' '}
            {t.tableTrue}: {hovered.trueKm.toFixed(2)} km · {t.tableEstimated}:{' '}
            {hovered.estimatedKm.toFixed(2)} km ({hovered.relativeError >= 0 ? '+' : ''}
            {Math.round(hovered.relativeError * 100)}%)
          </span>
        ) : (
          <span>
            {t.kpiScale}: {overallScaleFactor.toFixed(2)}× (slope)
          </span>
        )}
      </div>
    </div>
  );
}
