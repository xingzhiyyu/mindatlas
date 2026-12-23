import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { matchMetroLine } from '../data/metroColors';
import type {
  CityConfig,
  Locale,
  Point2D,
  ProjectedFeature,
  ProjectedMapLayers,
  ReconstructedLandmark,
  TPSDeformationSummary,
} from '../types';

export interface SharedViewportBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MapCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
}

interface MapCanvasProps {
  city: CityConfig;
  locale: Locale;
  trueLayers: ProjectedMapLayers | null;
  deformedLayers: ProjectedMapLayers | null;
  /** Exact TPS-transformed landmark coordinates matching deformedLayers so pins never detach from coastlines */
  deformedLandmarkPositions?: Record<string, Point2D> | null;
  landmarks: ReconstructedLandmark[];
  /** 0 = pure real map, 1 = full mental map */
  morphT: number;
  /** Shared km bounds locked across both true & mental maps to prevent auto-scaling */
  viewportBounds: SharedViewportBounds;
  /** If true, draw faint true map underneath the morphed map */
  showTrueGhost?: boolean;
  /** If true, draw true -> mental displacement arrows */
  showVectors?: boolean;
  /** If true, draw per-landmark uncertainty halos */
  showUncertainty?: boolean;
  /** If true, overlay official color-coded metro/subway lines */
  showMetro?: boolean;
  /** Optional Jacobian field to visualize local stretch/compression/folding */
  jacobianSummary?: TPSDeformationSummary | null;
  showJacobian?: boolean;
  /** Optional group aligned ellipses (for Group Research aligned-individual view) */
  groupEllipses?: Array<{
    id: string;
    meanPos: Point2D;
    truePos: Point2D;
    stdX: number;
    stdY: number;
    sampleCount: number;
  }>;
}

/**
 * Compute shared kilometer bounds across BOTH true and mental coordinates so that
 * side-by-side and overlay views ALWAYS use the exact same geographic scale.
 */
export function computeSharedViewportBounds(
  landmarks: ReconstructedLandmark[],
  trueLayers: ProjectedMapLayers | null,
  deformedLayers: ProjectedMapLayers | null,
): SharedViewportBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const include = (p: Point2D) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  };

  for (const lm of landmarks) {
    include(lm.truePos);
    if (lm.constraintLevel !== 'unobserved') {
      include(lm.mentalPos);
    }
  }

  // Also include true coastline/road bounds (clamped against extreme TPS edge blow-up)
  if (trueLayers) {
    for (const f of [...trueLayers.coastlines, ...trueLayers.roads.slice(0, 60)]) {
      for (const pt of f.points) include(pt);
    }
  }

  // Include reasonable deformed points (within 2.5x true span so outlier extrapolation doesn't crush the city)
  if (deformedLayers && Number.isFinite(minX)) {
    const baseSpan = Math.max(8, maxX - minX, maxY - minY);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const limit = baseSpan * 1.45;
    for (const lm of landmarks) {
      if (lm.constraintLevel !== 'unobserved') {
        if (Math.abs(lm.mentalPos.x - cx) < limit && Math.abs(lm.mentalPos.y - cy) < limit) {
          include(lm.mentalPos);
        }
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: -12, maxX: 12, minY: -10, maxY: 10 };
  }

  const padX = Math.max(2.0, (maxX - minX) * 0.12);
  const padY = Math.max(2.0, (maxY - minY) * 0.12);
  return {
    minX: minX - padX,
    maxX: maxX + padX,
    minY: minY - padY,
    maxY: maxY + padY,
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function pickScaleBarKm(pxPerKm: number): number {
  const candidates = [0.5, 1, 2, 5, 10, 20, 50];
  for (const km of candidates) {
    const px = km * pxPerKm;
    if (px >= 52 && px <= 130) return km;
  }
  return 5;
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(
  {
    city,
    locale,
    trueLayers,
    deformedLayers,
    deformedLandmarkPositions = null,
    landmarks,
    morphT,
    viewportBounds,
    showTrueGhost = false,
    showVectors = false,
    showUncertainty = true,
    showMetro = true,
    jacobianSummary = null,
    showJacobian = false,
    groupEllipses,
  },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const render = () => {
      const rect = wrap.getBoundingClientRect();
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Paper canvas background
      ctx.fillStyle = '#fdfcf9';
      ctx.fillRect(0, 0, width, height);

      const pad = 28;
      const worldW = Math.max(1e-3, viewportBounds.maxX - viewportBounds.minX);
      const worldH = Math.max(1e-3, viewportBounds.maxY - viewportBounds.minY);
      const pxPerKm = Math.min((width - pad * 2) / worldW, (height - pad * 2) / worldH);

      const centerX = (viewportBounds.minX + viewportBounds.maxX) / 2;
      const centerY = (viewportBounds.minY + viewportBounds.maxY) / 2;

      const toScreen = (pt: Point2D): Point2D => ({
        x: width / 2 + (pt.x - centerX) * pxPerKm,
        y: height / 2 - (pt.y - centerY) * pxPerKm,
      });

      // Subtle 5 km coordinate graticule
      const gridStep = worldW > 35 ? 10 : 5;
      ctx.strokeStyle = 'rgba(210, 204, 192, 0.42)';
      ctx.lineWidth = 0.75;
      const gxStart = Math.floor(viewportBounds.minX / gridStep) * gridStep;
      const gyStart = Math.floor(viewportBounds.minY / gridStep) * gridStep;
      ctx.beginPath();
      for (let gx = gxStart; gx <= viewportBounds.maxX + gridStep; gx += gridStep) {
        const s = toScreen({ x: gx, y: 0 });
        ctx.moveTo(s.x, 0);
        ctx.lineTo(s.x, height);
      }
      for (let gy = gyStart; gy <= viewportBounds.maxY + gridStep; gy += gridStep) {
        const s = toScreen({ x: 0, y: gy });
        ctx.moveTo(0, s.y);
        ctx.lineTo(width, s.y);
      }
      ctx.stroke();

      // Optional Jacobian field (local stretch/compression & folding overlay)
      if (showJacobian && jacobianSummary && morphT > 0.05) {
        const { bounds, gridCols, gridRows, cells } = jacobianSummary;
        const cellW = ((bounds.maxX - bounds.minX) / gridCols) * pxPerKm;
        const cellH = ((bounds.maxY - bounds.minY) / gridRows) * pxPerKm;
        const alphaScale = Math.min(1, morphT);

        for (const cell of cells) {
          const s = toScreen({ x: cell.x, y: cell.y });
          const x0 = s.x - cellW / 2;
          const y0 = s.y - cellH / 2;

          if (cell.folded) {
            ctx.fillStyle = `rgba(181, 82, 59, ${0.34 * alphaScale})`;
            ctx.fillRect(x0, y0, cellW, cellH);
            // Cross-hatch to signal orientation inversion / folding
            ctx.strokeStyle = `rgba(150, 48, 28, ${0.55 * alphaScale})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x0 + cellW, y0 + cellH);
            ctx.moveTo(x0 + cellW, y0);
            ctx.lineTo(x0, y0 + cellH);
            ctx.stroke();
          } else if (cell.det > 1.35) {
            const intensity = Math.min(0.24, (Math.log2(cell.det) / 3) * 0.24);
            ctx.fillStyle = `rgba(181, 82, 59, ${intensity * alphaScale})`;
            ctx.fillRect(x0, y0, cellW, cellH);
          } else if (cell.det < 0.72) {
            const intensity = Math.min(0.22, ((0.72 - cell.det) / 0.72) * 0.22);
            ctx.fillStyle = `rgba(92, 122, 100, ${intensity * alphaScale})`;
            ctx.fillRect(x0, y0, cellW, cellH);
          }
        }
      }

      const drawFeatureSet = (
        baseFeatures: ProjectedFeature[],
        targetFeatures: ProjectedFeature[] | null,
        t: number,
        style: { stroke?: string; fill?: string; lineWidth?: number; dash?: number[] },
      ) => {
        ctx.save();
        if (style.dash) ctx.setLineDash(style.dash);
        if (style.stroke) ctx.strokeStyle = style.stroke;
        if (style.fill) ctx.fillStyle = style.fill;
        if (style.lineWidth) ctx.lineWidth = style.lineWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        for (let i = 0; i < baseFeatures.length; i++) {
          const bf = baseFeatures[i];
          const tf = targetFeatures?.[i];
          if (bf.points.length < 2) continue;

          ctx.beginPath();
          for (let k = 0; k < bf.points.length; k++) {
            const p0 = bf.points[k];
            const p1 = tf && tf.points[k] ? tf.points[k] : p0;
            const sx = lerp(p0.x, p1.x, t);
            const sy = lerp(p0.y, p1.y, t);
            const sp = toScreen({ x: sx, y: sy });
            if (k === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          }
          if (bf.closed) ctx.closePath();
          if (style.fill && bf.closed) ctx.fill();
          if (style.stroke) ctx.stroke();
        }
        ctx.restore();
      };

      // Ghost true layers when in overlay mode
      if (showTrueGhost && trueLayers) {
        drawFeatureSet(trueLayers.coastlines, null, 0, {
          stroke: 'rgba(76, 111, 132, 0.25)',
          lineWidth: 1.1,
          dash: [3, 3],
        });
        drawFeatureSet(trueLayers.rivers, null, 0, {
          stroke: 'rgba(76, 111, 132, 0.2)',
          lineWidth: 1,
        });
        drawFeatureSet(trueLayers.roads, null, 0, {
          stroke: 'rgba(130, 125, 115, 0.14)',
          lineWidth: 0.7,
        });
      }

      // Main morphed OSM vector layers
      if (trueLayers) {
        const target = deformedLayers;
        drawFeatureSet(trueLayers.parks, target?.parks ?? null, morphT, {
          fill: 'rgba(116, 146, 120, 0.22)',
          stroke: 'rgba(92, 122, 100, 0.35)',
          lineWidth: 0.7,
        });
        drawFeatureSet(trueLayers.waterBodies, target?.waterBodies ?? null, morphT, {
          fill: 'rgba(91, 126, 148, 0.24)',
          stroke: 'rgba(76, 111, 132, 0.45)',
          lineWidth: 0.8,
        });
        drawFeatureSet(trueLayers.districts, target?.districts ?? null, morphT, {
          stroke: 'rgba(145, 138, 126, 0.35)',
          lineWidth: 0.8,
          dash: [4, 4],
        });
        drawFeatureSet(trueLayers.roads, target?.roads ?? null, morphT, {
          stroke: 'rgba(138, 132, 122, 0.42)',
          lineWidth: 0.85,
        });
        drawFeatureSet(trueLayers.rivers, target?.rivers ?? null, morphT, {
          stroke: 'rgba(76, 111, 132, 0.72)',
          lineWidth: 1.4,
        });
        drawFeatureSet(trueLayers.coastlines, target?.coastlines ?? null, morphT, {
          stroke: '#4c6f84',
          lineWidth: 1.6,
        });

        // Colored Metro / Subway overlay (warped seamlessly with TPS!)
        if (showMetro) {
          const metroMatched: Array<{ bf: ProjectedFeature; tf?: ProjectedFeature; color: string }> = [];
          const otherRail: Array<{ bf: ProjectedFeature; tf?: ProjectedFeature }> = [];

          for (let i = 0; i < trueLayers.railways.length; i++) {
            const bf = trueLayers.railways[i];
            const tf = target?.railways?.[i];
            const line = matchMetroLine(city.id, bf.name);
            const resolvedColor = line?.color ?? (bf.color && /^#[0-9a-fA-F]{3,6}$/.test(bf.color) ? bf.color : null);
            if (resolvedColor) {
              metroMatched.push({ bf, tf, color: resolvedColor });
            } else {
              otherRail.push({ bf, tf });
            }
          }

          // Subtle non-metro rail underneath
          if (otherRail.length > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(78, 82, 90, 0.34)';
            ctx.lineWidth = 0.9;
            ctx.setLineDash([2, 3]);
            for (const { bf, tf } of otherRail) {
              if (bf.points.length < 2) continue;
              ctx.beginPath();
              for (let k = 0; k < bf.points.length; k++) {
                const p0 = bf.points[k];
                const p1 = tf?.points[k] ?? p0;
                const sp = toScreen({ x: lerp(p0.x, p1.x, morphT), y: lerp(p0.y, p1.y, morphT) });
                if (k === 0) ctx.moveTo(sp.x, sp.y);
                else ctx.lineTo(sp.x, sp.y);
              }
              ctx.stroke();
            }
            ctx.restore();
          }

          // Soft paper halo + official colored metro strokes
          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          for (const { bf, tf, color } of metroMatched) {
            if (bf.points.length < 2) continue;
            ctx.beginPath();
            for (let k = 0; k < bf.points.length; k++) {
              const p0 = bf.points[k];
              const p1 = tf?.points[k] ?? p0;
              const sp = toScreen({ x: lerp(p0.x, p1.x, morphT), y: lerp(p0.y, p1.y, morphT) });
              if (k === 0) ctx.moveTo(sp.x, sp.y);
              else ctx.lineTo(sp.x, sp.y);
            }
            ctx.strokeStyle = 'rgba(253, 252, 249, 0.65)';
            ctx.lineWidth = 3.1;
            ctx.stroke();

            ctx.strokeStyle = color;
            ctx.globalAlpha = 0.82;
            ctx.lineWidth = 1.75;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          ctx.restore();
        } else {
          drawFeatureSet(trueLayers.railways, target?.railways ?? null, morphT, {
            stroke: 'rgba(78, 82, 90, 0.42)',
            lineWidth: 1.0,
            dash: [2, 3],
          });
        }
      }

      // Group aligned-individual ellipses (if rendered in Group Research mode)
      if (groupEllipses && groupEllipses.length > 0) {
        for (const el of groupEllipses) {
          if (el.sampleCount === 0) continue;
          const pTrue = toScreen(el.truePos);
          const pMean = toScreen({
            x: lerp(el.truePos.x, el.meanPos.x, morphT),
            y: lerp(el.truePos.y, el.meanPos.y, morphT),
          });

          // Vector from true to group mean
          ctx.strokeStyle = 'rgba(181, 82, 59, 0.55)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(pTrue.x, pTrue.y);
          ctx.lineTo(pMean.x, pMean.y);
          ctx.stroke();

          // Dispersion ellipse
          const rx = Math.max(4, Math.min(48, el.stdX * pxPerKm));
          const ry = Math.max(4, Math.min(48, el.stdY * pxPerKm));
          ctx.save();
          ctx.fillStyle = 'rgba(181, 82, 59, 0.12)';
          ctx.strokeStyle = 'rgba(181, 82, 59, 0.5)';
          ctx.setLineDash([3, 2]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(pMean.x, pMean.y, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Landmarks, displacement vectors, and uncertainty halos
      const nameById = new Map(city.landmarks.map((l) => [l.id, l.name[locale]]));

      for (const lm of landmarks) {
        const isObserved = lm.constraintLevel !== 'unobserved';
        const trueScreen = toScreen(lm.truePos);
        const mappedPos = deformedLandmarkPositions?.[lm.id] ?? lm.mentalPos;
        const curPos = {
          x: lerp(lm.truePos.x, mappedPos.x, morphT),
          y: lerp(lm.truePos.y, mappedPos.y, morphT),
        };
        const curScreen = toScreen(curPos);

        // Uncertainty halo for observed landmarks when morphed
        if (showUncertainty && isObserved && morphT > 0.05 && Number.isFinite(lm.uncertaintyKm)) {
          const radiusPx = Math.max(6, Math.min(44, lm.uncertaintyKm * pxPerKm));
          ctx.save();
          ctx.beginPath();
          ctx.arc(curScreen.x, curScreen.y, radiusPx, 0, Math.PI * 2);
          const isWeak = lm.constraintLevel !== 'well-constrained';
          ctx.strokeStyle = isWeak
            ? 'rgba(176, 129, 50, 0.65)'
            : 'rgba(76, 111, 132, 0.28)';
          ctx.fillStyle = isWeak
            ? 'rgba(176, 129, 50, 0.08)'
            : 'rgba(76, 111, 132, 0.04)';
          ctx.setLineDash(isWeak ? [3, 3] : [2, 4]);
          ctx.lineWidth = isWeak ? 1.2 : 0.9;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Displacement vector true -> mental
        if (showVectors && isObserved && morphT > 0.02) {
          ctx.save();
          ctx.strokeStyle = 'rgba(181, 82, 59, 0.62)';
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(trueScreen.x, trueScreen.y);
          ctx.lineTo(curScreen.x, curScreen.y);
          ctx.stroke();

          // True anchor dot
          ctx.fillStyle = 'rgba(26, 27, 30, 0.35)';
          ctx.beginPath();
          ctx.arc(trueScreen.x, trueScreen.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Landmark point
        ctx.beginPath();
        ctx.arc(curScreen.x, curScreen.y, isObserved ? 3.8 : 2.3, 0, Math.PI * 2);
        if (!isObserved) {
          ctx.fillStyle = 'rgba(138, 141, 147, 0.38)';
          ctx.fill();
        } else {
          ctx.fillStyle = morphT > 0.5 ? '#b5523b' : '#1a1b1e';
          ctx.fill();
          ctx.strokeStyle = '#fdfcf9';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }

        // Crisp label (full opacity for observed, faint for unobserved)
        const label = nameById.get(lm.id) ?? lm.id;
        ctx.font = isObserved
          ? '500 10.5px "Inter", "PingFang SC", sans-serif'
          : '400 9.5px "Inter", "PingFang SC", sans-serif';
        ctx.fillStyle = isObserved ? '#1a1b1e' : 'rgba(120, 122, 128, 0.45)';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';

        // Thin halo for readability over roads/coastlines
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(253, 252, 249, 0.88)';
        ctx.strokeText(label, curScreen.x + 6, curScreen.y);
        ctx.fillText(label, curScreen.x + 6, curScreen.y);
      }

      // Scale bar (bottom-left) — guarantees visual proof of locked km scale!
      const scaleKm = pickScaleBarKm(pxPerKm);
      const scalePx = scaleKm * pxPerKm;
      const sbX = 16;
      const sbY = height - 18;

      ctx.fillStyle = 'rgba(253, 252, 249, 0.85)';
      ctx.fillRect(sbX - 6, sbY - 18, scalePx + 14, 24);

      ctx.strokeStyle = '#1a1b1e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sbX, sbY - 4);
      ctx.lineTo(sbX, sbY);
      ctx.lineTo(sbX + scalePx, sbY);
      ctx.lineTo(sbX + scalePx, sbY - 4);
      ctx.stroke();

      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#1a1b1e';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${scaleKm} km`, sbX, sbY - 5);

      // Subtle North indicator (top-right)
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#5a5e66';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('N ↑', width - 14, 12);

      ctx.restore();
    };

    render();
    const obs = new ResizeObserver(render);
    obs.observe(wrap);
    return () => obs.disconnect();
  }, [
    city,
    locale,
    trueLayers,
    deformedLayers,
    deformedLandmarkPositions,
    landmarks,
    morphT,
    viewportBounds,
    showTrueGhost,
    showVectors,
    showUncertainty,
    showMetro,
    jacobianSummary,
    showJacobian,
    groupEllipses,
  ]);

  return (
    <div ref={wrapRef} className="map-canvas-wrap">
      <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%' }} />
    </div>
  );
});
