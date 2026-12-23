import type { CityConfig, Locale, TriangleViolation } from '../types';

interface TriangleDiagramProps {
  city: CityConfig;
  locale: Locale;
  violation: TriangleViolation;
}

/**
 * Geometric diagram illustrating why a triangle inequality violation (a + b < c)
 * cannot close on a flat Euclidean plane: two circles of radius a and b centered at the
 * endpoints of the longest segment c fail to intersect, leaving an explicit open gap.
 */
export function TriangleDiagram({ city, locale, violation }: TriangleDiagramProps) {
  const nameById = new Map(city.landmarks.map((l) => [l.id, l.name[locale]]));

  // Identify endpoints of the longest edge (A, C) and the third vertex (B)
  const A = violation.longEdge.from;
  const C = violation.longEdge.to;
  const B = [violation.idA, violation.idB, violation.idC].find((id) => id !== A && id !== C)!;

  // Find which short edge attaches to A vs C
  const edgeAB =
    violation.shortEdge1.from === A || violation.shortEdge1.to === A
      ? violation.shortEdge1
      : violation.shortEdge2;
  const edgeBC = edgeAB === violation.shortEdge1 ? violation.shortEdge2 : violation.shortEdge1;

  const dAC = violation.longEdge.distKm;
  const dAB = edgeAB.distKm;
  const dBC = edgeBC.distKm;

  const width = 420;
  const height = 165;
  const padX = 48;
  const baseW = width - padX * 2;
  const scale = baseW / Math.max(0.1, dAC);

  const ax = padX;
  const cx = padX + dAC * scale;
  const baseY = 114;

  const r1 = dAB * scale;
  const r2 = dBC * scale;
  const gapStart = ax + r1;
  const gapEnd = cx - r2;

  // Draw graceful 40-degree reach arcs near the gap so they never clip out of the SVG frame
  const arcAngle = 0.62;
  const aArcEndX = ax + r1 * Math.cos(arcAngle);
  const aArcEndY = baseY - r1 * Math.sin(arcAngle);
  const cArcEndX = cx - r2 * Math.cos(arcAngle);
  const cArcEndY = baseY - r2 * Math.sin(arcAngle);

  return (
    <div style={{ border: '1px solid var(--rule)', background: 'var(--bg-canvas)', padding: '14px 16px', marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
        <strong style={{ fontSize: 13.5 }}>
          {nameById.get(A)} — {nameById.get(B)} — {nameById.get(C)}
        </strong>
        <span className="tag over">
          {dAB.toFixed(1)} + {dBC.toFixed(1)} = {(dAB + dBC).toFixed(1)} &lt; {dAC.toFixed(1)} km (Δ {violation.excessKm.toFixed(2)} km)
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {/* Circular reach arcs centered at A (radius dAB) and C (radius dBC) */}
        <path
          d={`M ${ax + r1} ${baseY} A ${r1} ${r1} 0 0 0 ${aArcEndX} ${aArcEndY}`}
          fill="none"
          stroke="#4c6f84"
          strokeOpacity={0.42}
          strokeDasharray="3,3"
          strokeWidth={1.2}
        />
        <path
          d={`M ${cx - r2} ${baseY} A ${r2} ${r2} 0 0 1 ${cArcEndX} ${cArcEndY}`}
          fill="none"
          stroke="#5c7a64"
          strokeOpacity={0.45}
          strokeDasharray="3,3"
          strokeWidth={1.2}
        />

        {/* Longest baseline A — C */}
        <line x1={ax} y1={baseY + 22} x2={cx} y2={baseY + 22} stroke="#1a1b1e" strokeWidth={2} />
        <text
          x={(ax + cx) / 2}
          y={baseY + 38}
          textAnchor="middle"
          fontSize={10.5}
          fontFamily="JetBrains Mono, monospace"
          fill="#1a1b1e"
        >
          {nameById.get(A)}–{nameById.get(C)}: {dAC.toFixed(1)} km
        </text>

        {/* Short leg 1: A -> reach of B */}
        <line x1={ax} y1={baseY - 4} x2={gapStart} y2={baseY - 4} stroke="#4c6f84" strokeWidth={2.5} />
        <text
          x={(ax + gapStart) / 2}
          y={baseY - 14}
          textAnchor="middle"
          fontSize={10}
          fontFamily="JetBrains Mono, monospace"
          fill="#4c6f84"
        >
          {dAB.toFixed(1)} km
        </text>

        {/* Short leg 2: C -> reach of B */}
        <line x1={gapEnd} y1={baseY - 4} x2={cx} y2={baseY - 4} stroke="#5c7a64" strokeWidth={2.5} />
        <text
          x={(gapEnd + cx) / 2}
          y={baseY - 14}
          textAnchor="middle"
          fontSize={10}
          fontFamily="JetBrains Mono, monospace"
          fill="#5c7a64"
        >
          {dBC.toFixed(1)} km
        </text>

        {/* Unclosable gap highlight */}
        <line
          x1={gapStart}
          y1={baseY - 4}
          x2={gapEnd}
          y2={baseY - 4}
          stroke="#b5523b"
          strokeWidth={2.5}
          strokeDasharray="3,2"
        />
        <text
          x={(gapStart + gapEnd) / 2}
          y={baseY - 30}
          textAnchor="middle"
          fontSize={10}
          fontFamily="JetBrains Mono, monospace"
          fontWeight={600}
          fill="#b5523b"
        >
          gap {violation.excessKm.toFixed(1)} km
        </text>
        <line
          x1={(gapStart + gapEnd) / 2}
          y1={baseY - 26}
          x2={(gapStart + gapEnd) / 2}
          y2={baseY - 7}
          stroke="#b5523b"
          strokeWidth={1}
        />

        {/* Two non-meeting positions of B */}
        <circle cx={gapStart} cy={baseY - 4} r={3.5} fill="#4c6f84" />
        <circle cx={gapEnd} cy={baseY - 4} r={3.5} fill="#5c7a64" />
        <text
          x={(gapStart + gapEnd) / 2}
          y={20}
          textAnchor="middle"
          fontSize={10.5}
          fill="#5a5e66"
        >
          「{nameById.get(B)}」
        </text>

        {/* Endpoint markers A and C */}
        <circle cx={ax} cy={baseY + 22} r={4} fill="#1a1b1e" />
        <circle cx={cx} cy={baseY + 22} r={4} fill="#1a1b1e" />
        <text x={ax} y={baseY + 12} textAnchor="middle" fontSize={10.5} fill="#1a1b1e">
          {nameById.get(A)}
        </text>
        <text x={cx} y={baseY + 12} textAnchor="middle" fontSize={10.5} fill="#1a1b1e">
          {nameById.get(C)}
        </text>
      </svg>
    </div>
  );
}
