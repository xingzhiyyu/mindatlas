import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { matchMetroLine } from '../data/metroColors';
import type {
  CityConfig,
  EdgeResidual,
  Locale,
  MapTheme,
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

export interface MapCamera {
  zoom: number;
  /** World-space km pan offset (East-West) */
  panX: number;
  /** World-space km pan offset (North-South) */
  panY: number;
}

export const DEFAULT_CAMERA: MapCamera = { zoom: 1, panX: 0, panY: 0 };

export interface MapCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
}

interface MapCanvasProps {
  city: CityConfig;
  locale: Locale;
  trueLayers: ProjectedMapLayers | null;
  deformedLayers: ProjectedMapLayers | null;
  /** Optional closed outer administrative silhouette polygon(s) (true & TPS-warped) */
  trueBoundary?: Point2D[][] | null;
  deformedBoundary?: Point2D[][] | null;
  /** Optional D'Arcy Thompson transformation grid lines */
  trueGridLines?: Point2D[][] | null;
  deformedGridLines?: Point2D[][] | null;
  showWarpGrid?: boolean;
  /** Exact TPS-transformed landmark coordinates matching deformedLayers so pins never detach from coastlines */
  deformedLandmarkPositions?: Record<string, Point2D> | null;
  landmarks: ReconstructedLandmark[];
  /** Optional observed edge residuals for hover inspection */
  edgeResiduals?: EdgeResidual[];
  /** 0 = pure real map, 1 = full mental map */
  morphT: number;
  /** Shared km bounds locked across both true & mental maps to prevent auto-scaling */
  viewportBounds: SharedViewportBounds;
  /** Optional controlled synchronized camera (zoom + km pan) */
  camera?: MapCamera;
  onCameraChange?: (next: MapCamera) => void;
  /** Optional synchronized hovered landmark ID across side-by-side maps */
  hoveredLandmarkId?: string | null;
  onHoverLandmark?: (id: string | null) => void;
  /** Map coloring theme: 'cartographic' (typed fills & sea/land) or 'minimal' (archival linework) */
  mapTheme?: MapTheme;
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
 * Compute shared kilometer bounds tightly focused on the urban core landmarks
 * (across BOTH true and observed mental positions) so side-by-side and overlay views
 * ALWAYS share the exact same 1:1 km scale while opening at a large, legible core scale.
 * Users can zoom out or click "Full City" to inspect the entire municipal silhouette.
 */
export function computeSharedViewportBounds(
  landmarks: ReconstructedLandmark[],
  trueLayers: ProjectedMapLayers | null,
  _deformedLayers: ProjectedMapLayers | null,
  trueBoundary?: Point2D[][] | null,
  _deformedBoundary?: Point2D[][] | null,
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

  // First compute the true landmark core span to guard against extreme single-point mental outliers
  let tMinX = Infinity;
  let tMaxX = -Infinity;
  let tMinY = Infinity;
  let tMaxY = -Infinity;
  for (const lm of landmarks) {
    include(lm.truePos);
    if (lm.truePos.x < tMinX) tMinX = lm.truePos.x;
    if (lm.truePos.x > tMaxX) tMaxX = lm.truePos.x;
    if (lm.truePos.y < tMinY) tMinY = lm.truePos.y;
    if (lm.truePos.y > tMaxY) tMaxY = lm.truePos.y;
  }

  const coreSpan = Number.isFinite(tMinX) ? Math.max(8, tMaxX - tMinX, tMaxY - tMinY) : 20;
  const cx = Number.isFinite(tMinX) ? (tMinX + tMaxX) / 2 : 0;
  const cy = Number.isFinite(tMinY) ? (tMinY + tMaxY) / 2 : 0;
  const mentalClamp = coreSpan * 1.65;

  for (const lm of landmarks) {
    if (lm.constraintLevel !== 'unobserved') {
      if (
        Math.abs(lm.mentalPos.x - cx) < mentalClamp &&
        Math.abs(lm.mentalPos.y - cy) < mentalClamp
      ) {
        include(lm.mentalPos);
      }
    }
  }

  // Fallback if no landmarks exist
  if (!Number.isFinite(minX)) {
    if (trueBoundary && trueBoundary.length > 0) {
      for (const ring of trueBoundary) {
        for (const pt of ring) include(pt);
      }
    } else if (trueLayers) {
      for (const f of [...trueLayers.coastlines, ...trueLayers.roads.slice(0, 60)]) {
        for (const pt of f.points) include(pt);
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: -12, maxX: 12, minY: -10, maxY: 10 };
  }

  const padX = Math.max(2.2, (maxX - minX) * 0.16);
  const padY = Math.max(2.2, (maxY - minY) * 0.16);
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

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pickScaleBarKm(pxPerKm: number): number {
  const candidates = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  for (const km of candidates) {
    const px = km * pxPerKm;
    if (px >= 48 && px <= 135) return km;
  }
  return pxPerKm > 250 ? 0.2 : 100;
}

interface LabelBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(
  {
    city,
    locale,
    trueLayers,
    deformedLayers,
    trueBoundary = null,
    deformedBoundary = null,
    trueGridLines = null,
    deformedGridLines = null,
    showWarpGrid = true,
    deformedLandmarkPositions = null,
    landmarks,
    edgeResiduals = [],
    morphT,
    viewportBounds,
    camera: controlledCamera,
    onCameraChange,
    hoveredLandmarkId: controlledHoverId,
    onHoverLandmark,
    mapTheme = 'cartographic',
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
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 600,
    height: 450,
    dpr: 1,
  });
  const [sizeTick, setSizeTick] = useState(0);

  const [localCamera, setLocalCamera] = useState<MapCamera>(DEFAULT_CAMERA);
  const camera = controlledCamera ?? localCamera;
  const setCamera = useCallback(
    (next: MapCamera) => {
      if (onCameraChange) onCameraChange(next);
      else setLocalCamera(next);
    },
    [onCameraChange],
  );

  const [localHoverId, setLocalHoverId] = useState<string | null>(null);
  const hoveredId = controlledHoverId !== undefined ? controlledHoverId : localHoverId;
  const setHoveredId = useCallback(
    (id: string | null) => {
      if (onHoverLandmark) onHoverLandmark(id);
      else setLocalHoverId(id);
    },
    [onHoverLandmark],
  );

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    pxPerKm: number;
  }>({ active: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0, pxPerKm: 10 });

  const landmarkScreenPosRef = useRef<Array<{ id: string; x: number; y: number }>>([]);
  const [isDragging, setIsDragging] = useState(false);

  const landmarkMetaById = useMemo(
    () => new Map(city.landmarks.map((l) => [l.id, l])),
    [city.landmarks],
  );

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
  }));

  // Compute screen projection helper from current size, bounds, and camera
  const getProjectionMetrics = useCallback(() => {
    const { width, height } = sizeRef.current;
    const pad = 28;
    const worldW = Math.max(1e-3, viewportBounds.maxX - viewportBounds.minX);
    const worldH = Math.max(1e-3, viewportBounds.maxY - viewportBounds.minY);
    const basePxPerKm = Math.min((width - pad * 2) / worldW, (height - pad * 2) / worldH);
    const pxPerKm = basePxPerKm * camera.zoom;
    const centerX = (viewportBounds.minX + viewportBounds.maxX) / 2 + camera.panX;
    const centerY = (viewportBounds.minY + viewportBounds.maxY) / 2 + camera.panY;

    const toScreen = (pt: Point2D): Point2D => ({
      x: width / 2 + (pt.x - centerX) * pxPerKm,
      y: height / 2 - (pt.y - centerY) * pxPerKm,
    });
    const toWorld = (sx: number, sy: number): Point2D => ({
      x: centerX + (sx - width / 2) / pxPerKm,
      y: centerY - (sy - height / 2) / pxPerKm,
    });
    return { width, height, basePxPerKm, pxPerKm, centerX, centerY, toScreen, toWorld };
  }, [viewportBounds, camera]);

  // ResizeObserver ONLY reallocates canvas backing store when container size changes (60fps morphing!)
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const updateSize = () => {
      const rect = wrap.getBoundingClientRect();
      const width = Math.max(260, Math.floor(rect.width));
      const height = Math.max(220, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (
        sizeRef.current.width !== width ||
        sizeRef.current.height !== height ||
        sizeRef.current.dpr !== dpr
      ) {
        sizeRef.current = { width, height, dpr };
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        setSizeTick((t) => t + 1);
      }
    };

    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(wrap);
    return () => obs.disconnect();
  }, []);

  // Wheel zoom anchored at cursor (non-passive listener so page doesn't scroll while zooming map)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      const { width, height, basePxPerKm, centerX, centerY, toWorld } = getProjectionMetrics();
      const worldBefore = toWorld(sx, sy);

      const zoomFactor = Math.exp(-e.deltaY * 0.0018);
      const nextZoom = clamp(camera.zoom * zoomFactor, 0.12, 9.0);
      const nextPxPerKm = basePxPerKm * nextZoom;

      // Keep worldBefore pinned under cursor (sx, sy)
      const nextCenterX = worldBefore.x - (sx - width / 2) / nextPxPerKm;
      const nextCenterY = worldBefore.y + (sy - height / 2) / nextPxPerKm;
      const baseCenterX = (viewportBounds.minX + viewportBounds.maxX) / 2;
      const baseCenterY = (viewportBounds.minY + viewportBounds.maxY) / 2;

      setCamera({
        zoom: nextZoom,
        panX: nextCenterX - baseCenterX,
        panY: nextCenterY - baseCenterY,
      });
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [camera, getProjectionMetrics, setCamera, viewportBounds]);

  // Main cartographic draw pass (throttled via requestAnimationFrame)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rafId = requestAnimationFrame(() => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { dpr } = sizeRef.current;
      const { width, height, pxPerKm, toScreen } = getProjectionMetrics();
      const zoomStroke = Math.pow(camera.zoom, 0.25);

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isCarto = mapTheme === 'cartographic';
      const hasOceanFill =
        isCarto &&
        Boolean(trueLayers?.hasOcean && (trueLayers.landPolygons?.length ?? 0) > 0);
      const hasClosedSheet = Boolean(trueBoundary && trueBoundary.length > 0);

      const traceBoundaryPath = () => {
        if (!trueBoundary || trueBoundary.length === 0) return;
        ctx.beginPath();
        for (let r = 0; r < trueBoundary.length; r++) {
          const ring0 = trueBoundary[r];
          if (ring0.length < 4) continue;
          const ring1 = deformedBoundary?.[r];
          for (let k = 0; k < ring0.length; k++) {
            const p0 = ring0[k];
            const p1 = ring1?.[k] ?? p0;
            const sp = toScreen({
              x: lerp(p0.x, p1.x, morphT),
              y: lerp(p0.y, p1.y, morphT),
            });
            if (k === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          }
          ctx.closePath();
        }
      };

      // 1. Canvas backdrop + closed warped administrative silhouette clip
      const sheetBaseFill = hasOceanFill ? '#d8e5ec' : isCarto ? '#f6f2e9' : '#faf8f3';
      ctx.fillStyle = hasClosedSheet ? '#ede9df' : sheetBaseFill;
      ctx.fillRect(0, 0, width, height);

      if (hasClosedSheet) {
        // Subtle editorial elevation halo beneath the closed administrative silhouette
        ctx.save();
        traceBoundaryPath();
        ctx.shadowColor = 'rgba(42, 46, 52, 0.10)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = sheetBaseFill;
        ctx.fill();
        ctx.restore();

        ctx.save();
        traceBoundaryPath();
        ctx.fillStyle = sheetBaseFill;
        ctx.fill();
        ctx.clip();
      }

      const drawFeatureSet = (
        baseFeatures: ProjectedFeature[],
        targetFeatures: ProjectedFeature[] | null,
        t: number,
        style: { stroke?: string; fill?: string; lineWidth?: number; dash?: number[] },
      ) => {
        if (baseFeatures.length === 0) return;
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
            const sp = toScreen({
              x: lerp(p0.x, p1.x, t),
              y: lerp(p0.y, p1.y, t),
            });
            if (k === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          }
          if (bf.closed) ctx.closePath();
          if (style.fill && bf.closed) ctx.fill();
          if (style.stroke) ctx.stroke();
        }
        ctx.restore();
      };

      // 1b. Warped Land polygons over coastal ocean (so sea is blue & islands/peninsulas are warm land!)
      if (hasOceanFill && trueLayers) {
        drawFeatureSet(
          trueLayers.landPolygons,
          deformedLayers?.landPolygons ?? null,
          morphT,
          { fill: '#f6f2e9' },
        );
      }

      // 2. Reference Grid: D'Arcy Thompson TPS-warped graticule OR clean km grid
      if (showWarpGrid && trueGridLines && trueGridLines.length > 0) {
        ctx.save();
        ctx.strokeStyle = hasOceanFill
          ? 'rgba(116, 134, 146, 0.22)'
          : morphT > 0.04
            ? 'rgba(148, 138, 122, 0.28)'
            : 'rgba(196, 190, 178, 0.38)';
        ctx.lineWidth = 0.72;
        ctx.beginPath();
        for (let i = 0; i < trueGridLines.length; i++) {
          const baseLine = trueGridLines[i];
          const warpLine = deformedGridLines?.[i];
          for (let k = 0; k < baseLine.length; k++) {
            const p0 = baseLine[k];
            const p1 = warpLine?.[k] ?? p0;
            const sp = toScreen({
              x: lerp(p0.x, p1.x, morphT),
              y: lerp(p0.y, p1.y, morphT),
            });
            if (k === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          }
        }
        ctx.stroke();
        ctx.restore();
      } else {
        const worldW = Math.max(1e-3, viewportBounds.maxX - viewportBounds.minX) / camera.zoom;
        const gridStep = worldW > 35 ? 10 : worldW > 14 ? 5 : 2;
        ctx.strokeStyle = 'rgba(196, 190, 178, 0.36)';
        ctx.lineWidth = 0.7;
        const gxStart = Math.floor((viewportBounds.minX - 20) / gridStep) * gridStep;
        const gyStart = Math.floor((viewportBounds.minY - 20) / gridStep) * gridStep;
        ctx.beginPath();
        for (let gx = gxStart; gx <= viewportBounds.maxX + 20; gx += gridStep) {
          const s = toScreen({ x: gx, y: 0 });
          if (s.x < -2 || s.x > width + 2) continue;
          ctx.moveTo(s.x, 0);
          ctx.lineTo(s.x, height);
        }
        for (let gy = gyStart; gy <= viewportBounds.maxY + 20; gy += gridStep) {
          const s = toScreen({ x: 0, y: gy });
          if (s.y < -2 || s.y > height + 2) continue;
          ctx.moveTo(0, s.y);
          ctx.lineTo(width, s.y);
        }
        ctx.stroke();
      }

      // 3. Optional Jacobian local stretch / compression / fold heatmap
      if (showJacobian && jacobianSummary && morphT > 0.05) {
        const { bounds, gridCols, gridRows, cells } = jacobianSummary;
        const cellW = ((bounds.maxX - bounds.minX) / gridCols) * pxPerKm;
        const cellH = ((bounds.maxY - bounds.minY) / gridRows) * pxPerKm;
        const alphaScale = Math.min(1, morphT);

        for (const cell of cells) {
          const s = toScreen({ x: cell.x, y: cell.y });
          if (s.x + cellW < 0 || s.x - cellW > width || s.y + cellH < 0 || s.y - cellH > height) {
            continue;
          }
          const x0 = s.x - cellW / 2;
          const y0 = s.y - cellH / 2;

          if (cell.folded) {
            ctx.fillStyle = `rgba(181, 82, 59, ${0.32 * alphaScale})`;
            ctx.fillRect(x0, y0, cellW, cellH);
            ctx.strokeStyle = `rgba(150, 48, 28, ${0.52 * alphaScale})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x0 + cellW, y0 + cellH);
            ctx.moveTo(x0 + cellW, y0);
            ctx.lineTo(x0, y0 + cellH);
            ctx.stroke();
          } else if (cell.det > 1.35) {
            const intensity = Math.min(0.22, (Math.log2(cell.det) / 3) * 0.22);
            ctx.fillStyle = `rgba(181, 82, 59, ${intensity * alphaScale})`;
            ctx.fillRect(x0, y0, cellW, cellH);
          } else if (cell.det < 0.72) {
            const intensity = Math.min(0.2, ((0.72 - cell.det) / 0.72) * 0.2);
            ctx.fillStyle = `rgba(92, 122, 100, ${intensity * alphaScale})`;
            ctx.fillRect(x0, y0, cellW, cellH);
          }
        }
      }

      // 4. Ghost true map in overlay mode
      if (showTrueGhost && trueLayers) {
        drawFeatureSet(trueLayers.coastlines, null, 0, {
          stroke: 'rgba(70, 106, 128, 0.26)',
          lineWidth: 1.1 * zoomStroke,
          dash: [3, 3],
        });
        drawFeatureSet(trueLayers.rivers, null, 0, {
          stroke: 'rgba(70, 106, 128, 0.18)',
          lineWidth: 0.95 * zoomStroke,
        });
        drawFeatureSet(trueLayers.roads, null, 0, {
          stroke: 'rgba(130, 125, 115, 0.12)',
          lineWidth: 0.65 * zoomStroke,
        });
      }

      // 5. Typed Cartographic or Minimal OSM Vector Layers
      if (trueLayers) {
        const target = deformedLayers;

        // 5a. Typed landcover polygons (forest/woods, industrial/airports, campus, commercial)
        if (isCarto && trueLayers.landcover && trueLayers.landcover.length > 0) {
          const landcoverStyles: Record<string, { fill: string; stroke?: string }> = {
            forest: { fill: '#dde7d6' },
            industrial: { fill: '#e6e5e0', stroke: 'rgba(176, 174, 166, 0.45)' },
            campus: { fill: '#ede4d2', stroke: 'rgba(196, 180, 152, 0.45)' },
            commercial: { fill: '#f1e2d3', stroke: 'rgba(208, 176, 148, 0.45)' },
          };
          for (const kind of ['forest', 'industrial', 'campus', 'commercial']) {
            const st = landcoverStyles[kind];
            const baseSub: ProjectedFeature[] = [];
            const targetSub: ProjectedFeature[] = [];
            for (let i = 0; i < trueLayers.landcover.length; i++) {
              if (trueLayers.landcover[i].kind === kind) {
                baseSub.push(trueLayers.landcover[i]);
                if (target?.landcover?.[i]) targetSub.push(target.landcover[i]);
              }
            }
            drawFeatureSet(baseSub, targetSub.length === baseSub.length ? targetSub : null, morphT, {
              fill: st.fill,
              stroke: st.stroke,
              lineWidth: 0.55 * zoomStroke,
            });
          }
        }

        // 5b. Urban parks (botanical sage)
        drawFeatureSet(trueLayers.parks, target?.parks ?? null, morphT, {
          fill: isCarto ? '#cde0c5' : 'rgba(128, 158, 130, 0.24)',
          stroke: isCarto ? 'rgba(104, 138, 102, 0.48)' : 'rgba(92, 122, 100, 0.36)',
          lineWidth: 0.65 * zoomStroke,
        });

        // 5c. Inland water bodies & wide river polygons (harbour/river blue)
        drawFeatureSet(trueLayers.waterBodies, target?.waterBodies ?? null, morphT, {
          fill: isCarto ? '#cbe0ec' : 'rgba(108, 145, 168, 0.26)',
          stroke: isCarto ? 'rgba(90, 132, 156, 0.58)' : 'rgba(70, 106, 128, 0.48)',
          lineWidth: 0.75 * zoomStroke,
        });

        // 5d. Administrative district boundaries
        drawFeatureSet(trueLayers.districts, target?.districts ?? null, morphT, {
          stroke: isCarto ? 'rgba(136, 128, 116, 0.34)' : 'rgba(148, 140, 128, 0.32)',
          lineWidth: 0.75 * zoomStroke,
          dash: [4, 4],
        });

        // 5e. Rivers
        drawFeatureSet(trueLayers.rivers, target?.rivers ?? null, morphT, {
          stroke: isCarto ? 'rgba(155, 192, 212, 0.42)' : 'rgba(108, 145, 168, 0.22)',
          lineWidth: (isCarto ? 3.8 : 3.4) * zoomStroke,
        });
        drawFeatureSet(trueLayers.rivers, target?.rivers ?? null, morphT, {
          stroke: isCarto ? '#74a1ba' : 'rgba(70, 106, 128, 0.76)',
          lineWidth: (isCarto ? 1.45 : 1.3) * zoomStroke,
        });

        // 5f. Road hierarchy (motorways in warm amber vs trunk/primary in light cream-graphite)
        if (isCarto) {
          const motorBase: ProjectedFeature[] = [];
          const motorTarget: ProjectedFeature[] = [];
          const otherBase: ProjectedFeature[] = [];
          const otherTarget: ProjectedFeature[] = [];
          for (let i = 0; i < trueLayers.roads.length; i++) {
            const rf = trueLayers.roads[i];
            const tf = target?.roads?.[i];
            if (rf.kind === 'motorway') {
              motorBase.push(rf);
              if (tf) motorTarget.push(tf);
            } else {
              otherBase.push(rf);
              if (tf) otherTarget.push(tf);
            }
          }
          // Trunk / primary roads
          drawFeatureSet(otherBase, otherTarget.length === otherBase.length ? otherTarget : null, morphT, {
            stroke: 'rgba(180, 172, 158, 0.72)',
            lineWidth: 1.85 * zoomStroke,
          });
          drawFeatureSet(otherBase, otherTarget.length === otherBase.length ? otherTarget : null, morphT, {
            stroke: '#fbf9f4',
            lineWidth: 0.9 * zoomStroke,
          });
          // Motorways / Expressways (muted archival amber)
          drawFeatureSet(motorBase, motorTarget.length === motorBase.length ? motorTarget : null, morphT, {
            stroke: 'rgba(182, 144, 88, 0.78)',
            lineWidth: 2.35 * zoomStroke,
          });
          drawFeatureSet(motorBase, motorTarget.length === motorBase.length ? motorTarget : null, morphT, {
            stroke: '#e6c68e',
            lineWidth: 1.25 * zoomStroke,
          });
        } else {
          drawFeatureSet(trueLayers.roads, target?.roads ?? null, morphT, {
            stroke: 'rgba(250, 248, 243, 0.6)',
            lineWidth: 1.7 * zoomStroke,
          });
          drawFeatureSet(trueLayers.roads, target?.roads ?? null, morphT, {
            stroke: 'rgba(136, 130, 120, 0.42)',
            lineWidth: 0.85 * zoomStroke,
          });
        }

        // 5g. Coastlines (sharp shore ink)
        if (!hasOceanFill) {
          drawFeatureSet(trueLayers.coastlines, target?.coastlines ?? null, morphT, {
            stroke: 'rgba(108, 145, 168, 0.24)',
            lineWidth: 4.4 * zoomStroke,
          });
        }
        drawFeatureSet(trueLayers.coastlines, target?.coastlines ?? null, morphT, {
          stroke: isCarto ? '#5a839b' : '#44687e',
          lineWidth: (isCarto ? 1.35 : 1.55) * zoomStroke,
        });

        // Official color-coded Metro / Subway overlay
        if (showMetro) {
          const metroMatched: Array<{ bf: ProjectedFeature; tf?: ProjectedFeature; color: string }> =
            [];
          const otherRail: Array<{ bf: ProjectedFeature; tf?: ProjectedFeature }> = [];

          for (let i = 0; i < trueLayers.railways.length; i++) {
            const bf = trueLayers.railways[i];
            const tf = target?.railways?.[i];
            const line = matchMetroLine(city.id, bf.name);
            const resolvedColor =
              line?.color ?? (bf.color && /^#[0-9a-fA-F]{3,6}$/.test(bf.color) ? bf.color : null);
            if (resolvedColor) {
              metroMatched.push({ bf, tf, color: resolvedColor });
            } else {
              otherRail.push({ bf, tf });
            }
          }

          if (otherRail.length > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(78, 82, 90, 0.30)';
            ctx.lineWidth = 0.85 * zoomStroke;
            ctx.setLineDash([2, 3]);
            for (const { bf, tf } of otherRail) {
              if (bf.points.length < 2) continue;
              ctx.beginPath();
              for (let k = 0; k < bf.points.length; k++) {
                const p0 = bf.points[k];
                const p1 = tf?.points[k] ?? p0;
                const sp = toScreen({
                  x: lerp(p0.x, p1.x, morphT),
                  y: lerp(p0.y, p1.y, morphT),
                });
                if (k === 0) ctx.moveTo(sp.x, sp.y);
                else ctx.lineTo(sp.x, sp.y);
              }
              ctx.stroke();
            }
            ctx.restore();
          }

          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          for (const { bf, tf, color } of metroMatched) {
            if (bf.points.length < 2) continue;
            ctx.beginPath();
            for (let k = 0; k < bf.points.length; k++) {
              const p0 = bf.points[k];
              const p1 = tf?.points[k] ?? p0;
              const sp = toScreen({
                x: lerp(p0.x, p1.x, morphT),
                y: lerp(p0.y, p1.y, morphT),
              });
              if (k === 0) ctx.moveTo(sp.x, sp.y);
              else ctx.lineTo(sp.x, sp.y);
            }
            ctx.strokeStyle = 'rgba(250, 248, 243, 0.78)';
            ctx.lineWidth = 3.2 * zoomStroke;
            ctx.stroke();

            ctx.strokeStyle = color;
            ctx.globalAlpha = hoveredId ? 0.48 : 0.84;
            ctx.lineWidth = 1.8 * zoomStroke;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          ctx.restore();
        } else {
          drawFeatureSet(trueLayers.railways, target?.railways ?? null, morphT, {
            stroke: 'rgba(78, 82, 90, 0.36)',
            lineWidth: 0.95 * zoomStroke,
            dash: [2, 3],
          });
        }
      }

      // Close the warped administrative silhouette clip and stroke its authoritative outer border
      if (hasClosedSheet) {
        ctx.restore();
        ctx.save();
        traceBoundaryPath();
        ctx.strokeStyle = isCarto
          ? hasOceanFill
            ? 'rgba(86, 114, 132, 0.58)'
            : 'rgba(104, 98, 88, 0.68)'
          : 'rgba(132, 124, 112, 0.62)';
        ctx.lineWidth = 1.45;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }

      // 6. Group aligned-individual ellipses
      if (groupEllipses && groupEllipses.length > 0) {
        for (const el of groupEllipses) {
          if (el.sampleCount === 0) continue;
          const pTrue = toScreen(el.truePos);
          const pMean = toScreen({
            x: lerp(el.truePos.x, el.meanPos.x, morphT),
            y: lerp(el.truePos.y, el.meanPos.y, morphT),
          });

          ctx.strokeStyle = 'rgba(181, 82, 59, 0.55)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(pTrue.x, pTrue.y);
          ctx.lineTo(pMean.x, pMean.y);
          ctx.stroke();

          const rx = Math.max(4, Math.min(54, el.stdX * pxPerKm));
          const ry = Math.max(4, Math.min(54, el.stdY * pxPerKm));
          ctx.save();
          ctx.fillStyle = 'rgba(181, 82, 59, 0.11)';
          ctx.strokeStyle = 'rgba(181, 82, 59, 0.52)';
          ctx.setLineDash([3, 2]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(pMean.x, pMean.y, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Compute current screen positions of all landmarks
      const screenById = new Map<string, { lm: ReconstructedLandmark; cur: Point2D; trueS: Point2D; isObserved: boolean }>();
      const screenList: Array<{ id: string; x: number; y: number }> = [];

      for (const lm of landmarks) {
        const isObserved = lm.constraintLevel !== 'unobserved';
        const trueS = toScreen(lm.truePos);
        const mappedPos = deformedLandmarkPositions?.[lm.id] ?? lm.mentalPos;
        const cur = toScreen({
          x: lerp(lm.truePos.x, mappedPos.x, morphT),
          y: lerp(lm.truePos.y, mappedPos.y, morphT),
        });
        screenById.set(lm.id, { lm, cur, trueS, isObserved });
        screenList.push({ id: lm.id, x: cur.x, y: cur.y });
      }
      landmarkScreenPosRef.current = screenList;

      // 7. Hover-highlighted incident observation edges
      if (hoveredId && edgeResiduals.length > 0) {
        const incident = edgeResiduals.filter((e) => e.idA === hoveredId || e.idB === hoveredId);
        for (const e of incident) {
          const a = screenById.get(e.idA);
          const b = screenById.get(e.idB);
          if (!a || !b) continue;

          const over = e.relativeError > 0.08;
          const under = e.relativeError < -0.08;
          const edgeColor = over ? '#b5523b' : under ? '#4c7557' : '#4c6f84';

          ctx.save();
          ctx.strokeStyle = edgeColor;
          ctx.lineWidth = 1.65;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(a.cur.x, a.cur.y);
          ctx.lineTo(b.cur.x, b.cur.y);
          ctx.stroke();

          // Midpoint distance callout pill
          const mx = (a.cur.x + b.cur.x) / 2;
          const my = (a.cur.y + b.cur.y) / 2;
          const txt = `${e.estimatedKm.toFixed(1)} / ${e.trueKm.toFixed(1)}km`;
          ctx.font = '500 9.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(txt).width;
          ctx.fillStyle = 'rgba(250, 248, 243, 0.94)';
          ctx.strokeStyle = edgeColor;
          ctx.setLineDash([]);
          ctx.lineWidth = 0.85;
          ctx.fillRect(mx - tw / 2 - 4, my - 7, tw + 8, 14);
          ctx.strokeRect(mx - tw / 2 - 4, my - 7, tw + 8, 14);
          ctx.fillStyle = edgeColor;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, mx, my);
          ctx.restore();
        }
      }

      // 8. Uncertainty halos & directional displacement vectors (with arrowheads!)
      for (const lm of landmarks) {
        const entry = screenById.get(lm.id)!;
        const { cur, trueS, isObserved } = entry;
        const isHovered = hoveredId === lm.id;

        if (showUncertainty && isObserved && morphT > 0.05 && Number.isFinite(lm.uncertaintyKm)) {
          const radiusPx = clamp(lm.uncertaintyKm * pxPerKm, 6, 48);
          ctx.save();
          ctx.beginPath();
          ctx.arc(cur.x, cur.y, radiusPx, 0, Math.PI * 2);
          const isWeak = lm.constraintLevel !== 'well-constrained';
          ctx.strokeStyle = isWeak
            ? 'rgba(176, 129, 50, 0.62)'
            : 'rgba(76, 111, 132, 0.26)';
          ctx.fillStyle = isWeak
            ? 'rgba(176, 129, 50, 0.07)'
            : 'rgba(76, 111, 132, 0.035)';
          ctx.setLineDash(isWeak ? [3, 3] : [2, 4]);
          ctx.lineWidth = isHovered ? 1.5 : isWeak ? 1.15 : 0.85;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        if ((showVectors || isHovered) && isObserved && morphT > 0.02) {
          const dx = cur.x - trueS.x;
          const dy = cur.y - trueS.y;
          const distPx = Math.hypot(dx, dy);

          if (distPx > 3.5) {
            ctx.save();
            const alpha = hoveredId ? (isHovered ? 0.95 : 0.22) : 0.62;
            ctx.strokeStyle = `rgba(181, 82, 59, ${alpha})`;
            ctx.fillStyle = `rgba(181, 82, 59, ${alpha})`;
            ctx.lineWidth = isHovered ? 1.8 : 1.15;

            const ux = dx / distPx;
            const uy = dy / distPx;
            const tipX = cur.x - ux * 5.2;
            const tipY = cur.y - uy * 5.2;

            ctx.beginPath();
            ctx.moveTo(trueS.x, trueS.y);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();

            // Crisp directional arrowhead
            if (distPx > 12) {
              const headLen = isHovered ? 6.5 : 5;
              const angle = Math.atan2(dy, dx);
              ctx.beginPath();
              ctx.moveTo(tipX, tipY);
              ctx.lineTo(
                tipX - headLen * Math.cos(angle - 0.42),
                tipY - headLen * Math.sin(angle - 0.42),
              );
              ctx.lineTo(
                tipX - headLen * Math.cos(angle + 0.42),
                tipY - headLen * Math.sin(angle + 0.42),
              );
              ctx.closePath();
              ctx.fill();
            }

            // Hollow anchor ring at true physical position
            ctx.beginPath();
            ctx.arc(trueS.x, trueS.y, isHovered ? 3.2 : 2.3, 0, Math.PI * 2);
            ctx.fillStyle = '#faf8f3';
            ctx.fill();
            ctx.strokeStyle = `rgba(26, 27, 30, ${hoveredId ? (isHovered ? 0.8 : 0.25) : 0.48})`;
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 9. Landmark pins
      for (const lm of landmarks) {
        const entry = screenById.get(lm.id)!;
        const { cur, isObserved } = entry;
        const isHovered = hoveredId === lm.id;

        ctx.beginPath();
        const r = isHovered ? 5.6 : isObserved ? 3.9 : 2.2;
        ctx.arc(cur.x, cur.y, r, 0, Math.PI * 2);
        if (!isObserved) {
          ctx.fillStyle = isHovered ? '#4c6f84' : 'rgba(138, 141, 147, 0.42)';
          ctx.fill();
        } else {
          ctx.fillStyle = isHovered ? '#9c3621' : morphT > 0.5 ? '#b5523b' : '#1a1b1e';
          ctx.fill();
          ctx.strokeStyle = '#faf8f3';
          ctx.lineWidth = isHovered ? 2.0 : 1.4;
          ctx.stroke();
        }
      }

      // 10. Priority-Based 8-Direction Label Collision Avoidance
      const placedBoxes: LabelBox[] = [];
      const sortedForLabels = [...landmarks].sort((a, b) => {
        if (a.id === hoveredId) return -1;
        if (b.id === hoveredId) return 1;
        const obsA = a.constraintLevel !== 'unobserved' ? 1 : 0;
        const obsB = b.constraintLevel !== 'unobserved' ? 1 : 0;
        if (obsA !== obsB) return obsB - obsA;
        const pA = landmarkMetaById.get(a.id)?.prominence ?? 0;
        const pB = landmarkMetaById.get(b.id)?.prominence ?? 0;
        return pB - pA;
      });

      // Reserve small keep-out zones for scale bar & top-right zoom controls
      placedBoxes.push({ x0: 0, y0: height - 42, x1: 140, y1: height });
      placedBoxes.push({ x0: width - 48, y0: 0, x1: width, y1: 112 });

      for (const lm of sortedForLabels) {
        const entry = screenById.get(lm.id)!;
        const { cur, isObserved } = entry;
        const isHovered = hoveredId === lm.id;
        if (cur.x < -30 || cur.x > width + 30 || cur.y < -20 || cur.y > height + 20) continue;

        const meta = landmarkMetaById.get(lm.id);
        const label = meta?.name[locale] ?? lm.id;
        const fontSize = isHovered ? 12 : isObserved ? 10.8 : 9.5;
        ctx.font = isHovered
          ? `600 ${fontSize}px "Inter", "PingFang SC", sans-serif`
          : isObserved
            ? `500 ${fontSize}px "Inter", "PingFang SC", sans-serif`
            : `400 ${fontSize}px "Inter", "PingFang SC", sans-serif`;

        const tw = ctx.measureText(label).width;
        const th = fontSize + 3;
        const padBox = 2;

        // 8 inner radial candidates + 4 nudged outer candidates with leader tick
        const candidates: Array<{ x: number; y: number; needsLeader: boolean }> = [
          { x: cur.x + 7, y: cur.y - th / 2, needsLeader: false }, // E
          { x: cur.x + 6, y: cur.y - th - 4, needsLeader: false }, // NE
          { x: cur.x + 6, y: cur.y + 5, needsLeader: false }, // SE
          { x: cur.x - tw - 7, y: cur.y - th / 2, needsLeader: false }, // W
          { x: cur.x - tw / 2, y: cur.y - th - 6, needsLeader: false }, // N
          { x: cur.x - tw / 2, y: cur.y + 7, needsLeader: false }, // S
          { x: cur.x - tw - 6, y: cur.y - th - 4, needsLeader: false }, // NW
          { x: cur.x - tw - 6, y: cur.y + 5, needsLeader: false }, // SW
          // Outer ring (nudged with thin leader line)
          { x: cur.x + 18, y: cur.y - th - 10, needsLeader: true },
          { x: cur.x - tw - 18, y: cur.y - th - 10, needsLeader: true },
          { x: cur.x + 18, y: cur.y + 12, needsLeader: true },
          { x: cur.x - tw - 18, y: cur.y + 12, needsLeader: true },
        ];

        let chosen: { x: number; y: number; needsLeader: boolean } | null = null;
        for (const c of candidates) {
          const box: LabelBox = {
            x0: c.x - padBox,
            y0: c.y - padBox,
            x1: c.x + tw + padBox,
            y1: c.y + th + padBox,
          };
          if (box.x0 < 4 || box.x1 > width - 4 || box.y0 < 4 || box.y1 > height - 4) continue;
          if (!placedBoxes.some((b) => boxesOverlap(box, b))) {
            chosen = c;
            placedBoxes.push(box);
            break;
          }
        }

        // Always draw hovered landmark label; skip unobserved or deeply crowded ones gracefully
        if (!chosen) {
          if (isHovered) {
            chosen = candidates[0];
          } else {
            continue;
          }
        }

        const textY = chosen.y + th / 2;

        if (chosen.needsLeader) {
          ctx.save();
          ctx.strokeStyle = 'rgba(90, 94, 102, 0.45)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(cur.x, cur.y);
          const anchorX = chosen.x > cur.x ? chosen.x - 2 : chosen.x + tw + 2;
          ctx.lineTo(anchorX, textY);
          ctx.stroke();
          ctx.restore();
        }

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.lineJoin = 'round';
        ctx.lineWidth = isHovered ? 3.8 : 3.0;
        ctx.strokeStyle = 'rgba(250, 248, 243, 0.92)';
        ctx.strokeText(label, chosen.x, textY);

        ctx.fillStyle = isHovered
          ? '#9c3621'
          : isObserved
            ? hoveredId
              ? 'rgba(26, 27, 30, 0.55)'
              : '#1a1b1e'
            : 'rgba(118, 122, 128, 0.52)';
        ctx.fillText(label, chosen.x, textY);
      }

      // 11. Scale bar (bottom-left) — always reflects live synchronized km scale!
      const scaleKm = pickScaleBarKm(pxPerKm);
      const scalePx = scaleKm * pxPerKm;
      const sbX = 16;
      const sbY = height - 16;

      ctx.fillStyle = 'rgba(250, 248, 243, 0.90)';
      ctx.fillRect(sbX - 6, sbY - 20, scalePx + 14, 26);

      ctx.strokeStyle = '#1a1b1e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sbX, sbY - 5);
      ctx.lineTo(sbX, sbY);
      ctx.lineTo(sbX + scalePx, sbY);
      ctx.lineTo(sbX + scalePx, sbY - 5);
      ctx.stroke();

      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#1a1b1e';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${scaleKm} km`, sbX, sbY - 6);

      // Subtle compass mark next to scale bar
      ctx.fillStyle = '#5a5e66';
      ctx.fillText('N ↑', sbX + scalePx + 12, sbY - 2);

      ctx.restore();
    });

    return () => cancelAnimationFrame(rafId);
  }, [
    city,
    locale,
    trueLayers,
    deformedLayers,
    trueBoundary,
    deformedBoundary,
    trueGridLines,
    deformedGridLines,
    showWarpGrid,
    deformedLandmarkPositions,
    landmarks,
    edgeResiduals,
    morphT,
    viewportBounds,
    camera,
    hoveredId,
    mapTheme,
    showTrueGhost,
    showVectors,
    showUncertainty,
    showMetro,
    jacobianSummary,
    showJacobian,
    groupEllipses,
    sizeTick,
    getProjectionMetrics,
    landmarkMetaById,
  ]);

  // Pointer drag pan & landmark hit-testing
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { pxPerKm } = getProjectionMetrics();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: camera.panX,
      startPanY: camera.panY,
      pxPerKm,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      const dxPx = e.clientX - dragRef.current.startX;
      const dyPx = e.clientY - dragRef.current.startY;
      setCamera({
        zoom: camera.zoom,
        panX: dragRef.current.startPanX - dxPx / dragRef.current.pxPerKm,
        panY: dragRef.current.startPanY + dyPx / dragRef.current.pxPerKm,
      });
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    let bestId: string | null = null;
    let bestD = 16;
    for (const pt of landmarkScreenPosRef.current) {
      const d = Math.hypot(pt.x - sx, pt.y - sy);
      if (d < bestD) {
        bestD = d;
        bestId = pt.id;
      }
    }
    if (bestId !== hoveredId) {
      setHoveredId(bestId);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const hoveredLm = hoveredId ? landmarks.find((l) => l.id === hoveredId) ?? null : null;
  const hoveredMeta = hoveredId ? landmarkMetaById.get(hoveredId) ?? null : null;
  const isZoomedOrPanned =
    Math.abs(camera.zoom - 1) > 0.02 || Math.abs(camera.panX) > 0.05 || Math.abs(camera.panY) > 0.05;

  // Compute exact synchronized camera to fit the entire administrative municipality
  const fullCityCamera = useMemo<MapCamera | null>(() => {
    if (!trueBoundary || trueBoundary.length === 0) return null;
    let fMinX = Infinity;
    let fMaxX = -Infinity;
    let fMinY = Infinity;
    let fMaxY = -Infinity;
    const include = (p: Point2D) => {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      if (p.x < fMinX) fMinX = p.x;
      if (p.x > fMaxX) fMaxX = p.x;
      if (p.y < fMinY) fMinY = p.y;
      if (p.y > fMaxY) fMaxY = p.y;
    };
    for (const ring of trueBoundary) {
      for (const pt of ring) include(pt);
    }
    if (!Number.isFinite(fMinX)) return null;
    const trueSpan = Math.max(10, fMaxX - fMinX, fMaxY - fMinY);
    const tcx = (fMinX + fMaxX) / 2;
    const tcy = (fMinY + fMaxY) / 2;
    if (deformedBoundary && deformedBoundary.length > 0) {
      const lim = trueSpan * 1.45;
      for (const ring of deformedBoundary) {
        for (const pt of ring) {
          if (Math.abs(pt.x - tcx) < lim && Math.abs(pt.y - tcy) < lim) include(pt);
        }
      }
    }
    const padX = (fMaxX - fMinX) * 0.06;
    const padY = (fMaxY - fMinY) * 0.06;
    const fullW = Math.max(1, fMaxX - fMinX + padX * 2);
    const fullH = Math.max(1, fMaxY - fMinY + padY * 2);
    const baseW = Math.max(1, viewportBounds.maxX - viewportBounds.minX);
    const baseH = Math.max(1, viewportBounds.maxY - viewportBounds.minY);
    const fitZoom = clamp(Math.min(baseW / fullW, baseH / fullH), 0.12, 1.0);
    const baseCx = (viewportBounds.minX + viewportBounds.maxX) / 2;
    const baseCy = (viewportBounds.minY + viewportBounds.maxY) / 2;
    return {
      zoom: fitZoom,
      panX: (fMinX + fMaxX) / 2 - baseCx,
      panY: (fMinY + fMaxY) / 2 - baseCy,
    };
  }, [trueBoundary, deformedBoundary, viewportBounds]);

  const isAtFullCity = Boolean(
    fullCityCamera &&
      Math.abs(camera.zoom - fullCityCamera.zoom) < 0.04 &&
      Math.abs(camera.panX - fullCityCamera.panX) < 1.5 &&
      Math.abs(camera.panY - fullCityCamera.panY) < 1.5,
  );
  const fullCityLabel =
    locale === 'en' ? 'Full' : locale === 'ja' ? '全域' : '全市';
  const coreLabel =
    locale === 'en' ? 'Core' : locale === 'ja' ? '都心' : '核心';

  return (
    <div ref={wrapRef} className="map-canvas-wrap">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setIsDragging(false);
          setHoveredId(null);
        }}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: isDragging ? 'grabbing' : hoveredId ? 'pointer' : 'grab',
          touchAction: 'none',
        }}
      />

      {/* Minimal zoom / core-vs-full-city cartographic controls */}
      <div className="map-zoom-controls" aria-label="Map zoom controls">
        <button
          type="button"
          className="map-zoom-btn"
          title="Zoom in"
          onClick={() => setCamera({ ...camera, zoom: clamp(camera.zoom * 1.35, 0.12, 9.0) })}
        >
          <Plus size={13} />
        </button>
        <button
          type="button"
          className="map-zoom-btn"
          title="Zoom out"
          onClick={() => setCamera({ ...camera, zoom: clamp(camera.zoom / 1.35, 0.12, 9.0) })}
        >
          <Minus size={13} />
        </button>
        {fullCityCamera && fullCityCamera.zoom < 0.92 && (
          <button
            type="button"
            className={`map-zoom-btn map-zoom-text-btn ${isAtFullCity ? 'active' : ''}`}
            title={isAtFullCity ? coreLabel : fullCityLabel}
            onClick={() => setCamera(isAtFullCity ? DEFAULT_CAMERA : fullCityCamera)}
          >
            {isAtFullCity ? coreLabel : fullCityLabel}
          </button>
        )}
        {isZoomedOrPanned && !isAtFullCity && (
          <button
            type="button"
            className="map-zoom-btn"
            title={coreLabel}
            onClick={() => setCamera(DEFAULT_CAMERA)}
          >
            <Maximize2 size={12} />
          </button>
        )}
      </div>

      {/* Hover landmark inspector badge */}
      {hoveredLm && hoveredMeta && (
        <div className="map-hover-badge">
          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{hoveredMeta.name[locale]}</div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
            {hoveredLm.constraintLevel === 'unobserved' ? (
              <span>unobserved</span>
            ) : (
              <>
                Δ {hoveredLm.displacementKm.toFixed(2)} km · deg {hoveredLm.degree}
                {Number.isFinite(hoveredLm.uncertaintyKm)
                  ? ` · ±${hoveredLm.uncertaintyKm.toFixed(1)} km`
                  : ''}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
