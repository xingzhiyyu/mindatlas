import {
  AlertTriangle,
  Check,
  Download,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  Share2,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPresentMetroLines } from '../data/metroColors';
import { formatInsight } from '../i18n/reportText';
import type { Translations } from '../i18n/translations';
import type {
  CityConfig,
  CityVectorMap,
  FullAnalysisBundle,
  Locale,
  MapTheme,
  SolverMode,
} from '../types';
import { drawMorphVideoFrame, type PosterFormat } from '../utils/sharePoster';
import {
  DEFAULT_CAMERA,
  MapCanvas,
  computeSharedViewportBounds,
  type MapCamera,
  type MapCanvasHandle,
} from './MapCanvas';
import { ScatterPlot } from './ScatterPlot';
import { ShareStudioModal } from './ShareStudioModal';
import { TriangleDiagram } from './TriangleDiagram';

interface ResultsViewProps {
  city: CityConfig;
  locale: Locale;
  t: Translations;
  analysis: FullAnalysisBundle | null;
  vectorMap: CityVectorMap | null;
  isComputing: boolean;
  isCaseStudy: boolean;
  isSavedToGroup: boolean;
  isSavingToGroup: boolean;
  canContinueAnswering: boolean;
  solverMode: SolverMode;
  onChangeSolverMode: (mode: SolverMode) => void;
  onContinueAnswering: () => void;
  onSaveToGroup: () => void;
  onRestart: () => void;
}

export function ResultsView({
  city,
  locale,
  t,
  analysis,
  vectorMap,
  isComputing,
  isCaseStudy,
  isSavedToGroup,
  isSavingToGroup,
  canContinueAnswering,
  solverMode,
  onChangeSolverMode,
  onContinueAnswering,
  onSaveToGroup,
  onRestart,
}: ResultsViewProps) {
  const [compareMode, setCompareMode] = useState<'side-by-side' | 'overlay'>('side-by-side');
  const [tpsVariant, setTpsVariant] = useState<'raw' | 'smooth'>('raw');
  const [morphPct, setMorphPct] = useState(100);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showJacobian, setShowJacobian] = useState(false);
  const [showMetro, setShowMetro] = useState(true);
  const [showWarpGrid, setShowWarpGrid] = useState(true);
  const [mapTheme, setMapTheme] = useState<MapTheme>('cartographic');
  const [showVectors, setShowVectors] = useState(true);
  const [showUncertainty, setShowUncertainty] = useState(true);
  const [camera, setCamera] = useState<MapCamera>(DEFAULT_CAMERA);
  const [hoveredLandmarkId, setHoveredLandmarkId] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [shareStudioOpen, setShareStudioOpen] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [recordProgressPct, setRecordProgressPct] = useState(0);

  // Reset synchronized camera when switching city
  useEffect(() => {
    setCamera(DEFAULT_CAMERA);
    setHoveredLandmarkId(null);
  }, [city.id]);

  const leftMapRef = useRef<MapCanvasHandle | null>(null);
  const rightMapRef = useRef<MapCanvasHandle | null>(null);
  const getTrueMapCanvas = useCallback(() => leftMapRef.current?.getCanvas() ?? null, []);
  const getMentalMapCanvas = useCallback(() => rightMapRef.current?.getCanvas() ?? null, []);

  // Smooth morph playback animation
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let dir = morphPct >= 100 ? -1 : 1;
    let cur = morphPct;
    let lastTs = performance.now();

    const step = (ts: number) => {
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;
      cur += dir * dt * 42;
      if (cur >= 100) {
        cur = 100;
        dir = -1;
      } else if (cur <= 0) {
        cur = 0;
        dir = 1;
      }
      setMorphPct(Math.round(cur));
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const activeDeformedLayers = useMemo(() => {
    if (!analysis?.deformedMap) return null;
    return tpsVariant === 'raw'
      ? analysis.deformedMap.rawDeformedLayers
      : analysis.deformedMap.smoothDeformedLayers;
  }, [analysis, tpsVariant]);

  const activeLandmarkPositions = useMemo(() => {
    if (!analysis?.deformedMap) return null;
    return tpsVariant === 'raw'
      ? analysis.deformedMap.rawLandmarkPositions
      : analysis.deformedMap.smoothLandmarkPositions;
  }, [analysis, tpsVariant]);

  const activeGridLines = useMemo(() => {
    if (!analysis?.deformedMap) return null;
    return tpsVariant === 'raw'
      ? analysis.deformedMap.rawDeformedGridLines
      : analysis.deformedMap.smoothDeformedGridLines;
  }, [analysis, tpsVariant]);

  const activeBoundary = useMemo(() => {
    if (!analysis?.deformedMap) return null;
    return tpsVariant === 'raw'
      ? analysis.deformedMap.rawDeformedBoundary
      : analysis.deformedMap.smoothDeformedBoundary;
  }, [analysis, tpsVariant]);

  const activeTpsSummary = useMemo(() => {
    if (!analysis?.deformedMap) return null;
    return tpsVariant === 'raw'
      ? analysis.deformedMap.rawSummary
      : analysis.deformedMap.smoothSummary;
  }, [analysis, tpsVariant]);

  const viewportBounds = useMemo(() => {
    if (!analysis) {
      return { minX: -12, maxX: 12, minY: -10, maxY: 10 };
    }
    return computeSharedViewportBounds(
      analysis.reconstruction.landmarks,
      analysis.deformedMap?.trueLayers ?? null,
      activeDeformedLayers,
      analysis.deformedMap?.trueBoundary ?? null,
      activeBoundary,
    );
  }, [analysis, activeDeformedLayers, activeBoundary]);

  const presentMetroLines = useMemo(() => {
    if (!analysis?.deformedMap) return [];
    return getPresentMetroLines(city.id, analysis.deformedMap.trueLayers.railways);
  }, [analysis?.deformedMap, city.id]);

  if (isComputing || !analysis) {
    return (
      <main className="container" style={{ padding: '96px 28px', textAlign: 'center' }}>
        <div className="eyebrow">WEB WORKER · SMACOF + TPS</div>
        <h2 className="serif" style={{ fontSize: 30, margin: '12px 0' }}>
          {t.computingMap}
        </h2>
      </main>
    );
  }

  const { reconstruction, embeddability, report, deformedMap } = analysis;
  const nameById = new Map(city.landmarks.map((l) => [l.id, l.name[locale]]));

  const scalePct = report.overallScalePct;
  const scaleDesc =
    Math.abs(scalePct) < 8
      ? t.scaleBalanced
      : scalePct > 0
        ? `+${scalePct}% ${t.scaleExpanded}`
        : `${scalePct}% ${t.scaleCompressed}`;

  const handleCopyShare = async () => {
    const lines = [
      `MindAtlas — ${city.name[locale]}`,
      `${t.kpiScale}: ${reconstruction.overallScaleFactor.toFixed(2)}× (${scaleDesc})`,
      `${t.kpiStress}: ${reconstruction.stress1.toFixed(3)} · ${t.kpiMAE}: ${reconstruction.meanAbsErrorKm.toFixed(2)} km`,
      `${t.kpiTriangles}: ${embeddability.violatedTriangles.length} / ${embeddability.observedTrianglesCount}`,
      '',
      ...report.insights.map((ins) => `• ${formatInsight(ins, city, locale).headline}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2600);
    } catch {
      // Clipboard blocked in some contexts; ignore gracefully
    }
  };

  const videoSupported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

  const handleOpenShareStudio = () => {
    setIsPlaying(false);
    setMorphPct(100);
    // Allow 1 animation frame so the mental map canvas is guaranteed at 100% before snapshotting
    requestAnimationFrame(() => setShareStudioOpen(true));
  };

  const handleRecordMorphVideo = (format: PosterFormat) => {
    if (!videoSupported || isRecordingVideo) return;
    const source = rightMapRef.current?.getCanvas();
    if (!source) return;

    const prevMorph = morphPct;
    setIsPlaying(false);
    setIsRecordingVideo(true);
    setRecordProgressPct(0);

    const isPortrait = format === 'portrait-3x4';
    const recCanvas = document.createElement('canvas');
    recCanvas.width = isPortrait ? 900 : 1280;
    recCanvas.height = isPortrait ? 1200 : 720;
    const recCtx = recCanvas.getContext('2d');
    if (!recCtx) {
      setIsRecordingVideo(false);
      return;
    }

    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    const stream = recCanvas.captureStream(30);
    const recorder = chosenMime
      ? new MediaRecorder(stream, { mimeType: chosenMime, videoBitsPerSecond: 4_500_000 })
      : new MediaRecorder(stream);

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: chosenMime || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mindatlas-${city.id}-morph-${isPortrait ? '3x4' : '16x9'}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setMorphPct(prevMorph);
      setIsRecordingVideo(false);
      setRecordProgressPct(0);
    };

    recorder.start(120);

    // 6.2s editorial loop: 0->100 (2.4s ease-in-out) + hold 100 (1.5s) + 100->0 (1.8s) + hold 0 (0.5s)
    const totalMs = 6200;
    const startTs = performance.now();
    const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);

    const step = (now: number) => {
      const elapsed = now - startTs;
      let pct = 0;
      if (elapsed < 2400) {
        pct = easeInOut(elapsed / 2400) * 100;
      } else if (elapsed < 3900) {
        pct = 100;
      } else if (elapsed < 5700) {
        pct = (1 - easeInOut((elapsed - 3900) / 1800)) * 100;
      } else {
        pct = 0;
      }

      setMorphPct(Math.round(pct));
      setRecordProgressPct(Math.min(100, Math.round((elapsed / totalMs) * 100)));

      const liveSrc = rightMapRef.current?.getCanvas();
      if (liveSrc) {
        drawMorphVideoFrame(
          recCtx,
          recCanvas.width,
          recCanvas.height,
          liveSrc,
          city,
          locale,
          pct,
          reconstruction.overallScaleFactor,
        );
      }

      if (elapsed < totalMs) {
        requestAnimationFrame(step);
      } else {
        recorder.stop();
        stream.getTracks().forEach((tr) => tr.stop());
      }
    };

    requestAnimationFrame(step);
  };

  const primaryDiagText =
    embeddability.diagnosis.primaryFactor === 'under-constrained'
      ? t.diagUnderConstrained
      : embeddability.diagnosis.primaryFactor === 'non-euclidean'
        ? t.diagNonEuclidean
        : embeddability.diagnosis.primaryFactor === 'numerical'
          ? t.diagNumerical
          : t.diagWellEmbedded;

  const sortedResiduals = [...reconstruction.edgeResiduals].sort(
    (a, b) => Math.abs(b.relativeError) - Math.abs(a.relativeError),
  );

  return (
    <main>
      {/* Results Header & KPI Strip */}
      <section className="results-header">
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}>
            <div>
              <div className="eyebrow">
                {t.resultsEyebrow} · {city.name[locale]}
                {isCaseStudy ? ' · HK NON-METRIC CASE STUDY' : ''}
              </div>
              <h1 className="section-title" style={{ fontSize: 'clamp(30px, 4vw, 42px)' }}>
                {t.resultsTitle}
              </h1>
            </div>

            <div className="toolbar-group">
              {canContinueAnswering && (
                <button type="button" className="btn-primary" onClick={onContinueAnswering}>
                  <PlusCircle size={15} />
                  {t.continueAnswering}
                </button>
              )}
              {!isCaseStudy && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isSavedToGroup || isSavingToGroup}
                  onClick={onSaveToGroup}
                >
                  {isSavedToGroup ? <Check size={15} /> : <UploadCloud size={15} />}
                  {isSavedToGroup ? t.savedAnonymously : t.saveToResearch}
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={handleCopyShare}>
                <Share2 size={15} />
                {copiedNotice ? t.copiedShareLink : t.shareReport}
              </button>
              <button type="button" className="btn-secondary" onClick={handleOpenShareStudio}>
                <Download size={15} />
                {locale === 'en' ? 'Poster / Video' : locale === 'ja' ? 'ポスター / 動画' : '海报 / 动画'}
              </button>
              <button type="button" className="btn-ghost" onClick={onRestart}>
                <RotateCcw size={14} />
                {t.restartNew}
              </button>
            </div>
          </div>

          <div className="kpi-strip">
            <div className="kpi-cell">
              <div className="kpi-label">{t.kpiScale}</div>
              <div className="kpi-value">{reconstruction.overallScaleFactor.toFixed(2)}×</div>
              <div className="kpi-sub">{scaleDesc}</div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-label">{t.kpiStress}</div>
              <div className="kpi-value">{reconstruction.stress1.toFixed(3)}</div>
              <div className="kpi-sub">
                RMSE {reconstruction.rmseFitKm.toFixed(2)} km · {reconstruction.converged ? 'converged' : 'max iter'}
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-label">{t.kpiMAE}</div>
              <div className="kpi-value">{reconstruction.meanAbsErrorKm.toFixed(2)} km</div>
              <div className="kpi-sub">
                {reconstruction.meanSignedErrorKm >= 0 ? '+' : ''}
                {reconstruction.meanSignedErrorKm.toFixed(2)} km bias
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-label">{t.kpiTriangles}</div>
              <div className="kpi-value">
                {embeddability.violatedTriangles.length} / {embeddability.observedTrianglesCount}
              </div>
              <div className="kpi-sub">
                {Math.round(embeddability.violationRate * 100)}% violated
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-label">{t.kpiObserved}</div>
              <div className="kpi-value">
                {reconstruction.connectivity.observedEdges} / {reconstruction.connectivity.observedLandmarks}
              </div>
              <div className="kpi-sub">
                {reconstruction.connectivity.isConnected ? '1 component' : `${reconstruction.connectivity.components.length} components`}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 01: Real Map vs. Warped Mental Map */}
      <section className="section-block">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">{t.mapSectionTitle}</h2>
              <p className="section-lead">{t.mapSectionLead}</p>
            </div>
            <span className="tag barrier">{t.sharedScaleBadge}</span>
          </div>

          {activeTpsSummary?.hasSevereFolding && (
            <div className="notice-banner danger" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 3 }} />
              <div>
                {t.foldingWarning}{' '}
                <span className="mono">
                  (folded: {Math.round(activeTpsSummary.foldedFraction * 100)}%, min det(J) = {activeTpsSummary.minDet.toFixed(2)})
                </span>
              </div>
            </div>
          )}

          {!reconstruction.connectivity.isGeometricallySufficient && (
            <div className="notice-banner" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 3 }} />
              <div>{t.underConstrainedWarning}</div>
            </div>
          )}

          <div className="map-toolbar">
            <div className="toolbar-group">
              <button
                type="button"
                className={`toggle-pill ${compareMode === 'side-by-side' ? 'active' : ''}`}
                onClick={() => setCompareMode('side-by-side')}
              >
                {t.modeSideBySide}
              </button>
              <button
                type="button"
                className={`toggle-pill ${compareMode === 'overlay' ? 'active' : ''}`}
                onClick={() => setCompareMode('overlay')}
              >
                {t.modeOverlay}
              </button>
              <span style={{ color: 'var(--rule-strong)' }}>|</span>
              <button
                type="button"
                className={`toggle-pill ${tpsVariant === 'raw' ? 'active' : ''}`}
                onClick={() => setTpsVariant('raw')}
              >
                {t.tpsRaw} (λ=1e-4)
              </button>
              <button
                type="button"
                className={`toggle-pill ${tpsVariant === 'smooth' ? 'active' : ''}`}
                onClick={() => setTpsVariant('smooth')}
              >
                {t.tpsSmooth} (λ=0.15)
              </button>
            </div>

            <div className="toolbar-group">
              <span className="eyebrow" style={{ marginRight: 2 }}>
                {t.solverLabel}:
              </span>
              {(
                [
                  ['topology-basin', t.solverTopologyBasin],
                  ['pure-stress', t.solverPureStress],
                  ['weak-prior', t.solverWeakPrior],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`toggle-pill ${solverMode === mode ? 'active' : ''}`}
                  onClick={() => onChangeSolverMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="toolbar-group">
              <button
                type="button"
                className={`toggle-pill ${mapTheme === 'cartographic' ? 'active' : ''}`}
                onClick={() => setMapTheme(mapTheme === 'cartographic' ? 'minimal' : 'cartographic')}
              >
                {mapTheme === 'cartographic' ? t.themeCartographic : t.themeMinimal}
              </button>
              <button
                type="button"
                className={`toggle-pill ${showMetro ? 'active' : ''}`}
                onClick={() => setShowMetro((v) => !v)}
              >
                {t.showMetro}
              </button>
              <button
                type="button"
                className={`toggle-pill ${showWarpGrid ? 'active' : ''}`}
                onClick={() => setShowWarpGrid((v) => !v)}
              >
                {t.showWarpGrid}
              </button>
              <button
                type="button"
                className={`toggle-pill ${showJacobian ? 'active' : ''}`}
                onClick={() => setShowJacobian((v) => !v)}
              >
                {t.showJacobian}
              </button>
              <button
                type="button"
                className={`toggle-pill ${showVectors ? 'active' : ''}`}
                onClick={() => setShowVectors((v) => !v)}
              >
                {t.showVectors}
              </button>
              <button
                type="button"
                className={`toggle-pill ${showUncertainty ? 'active' : ''}`}
                onClick={() => setShowUncertainty((v) => !v)}
              >
                {t.showUncertainty}
              </button>
            </div>
          </div>

          {/* 0% - 100% Continuous Morph Slider */}
          <div className="morph-bar">
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px' }}
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause morph' : 'Play morph'}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <span className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
              {t.morphReal}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={morphPct}
              onChange={(e) => {
                setIsPlaying(false);
                setMorphPct(Number(e.target.value));
              }}
              className="morph-slider"
              aria-label="Map deformation progress"
            />
            <span className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
              {t.morphMental}
            </span>
            <strong className="mono" style={{ fontSize: 13, minWidth: 42, textAlign: 'right' }}>
              {morphPct}%
            </strong>
          </div>

          <div className={`map-comparison-grid ${compareMode === 'overlay' ? 'single' : ''}`}>
            {compareMode === 'side-by-side' && (
              <div className="map-frame">
                <div className="map-frame-header">
                  <strong>{t.trueMapTitle}</strong>
                  <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                    0% · 1:1 km
                  </span>
                </div>
                <MapCanvas
                  ref={leftMapRef}
                  city={city}
                  locale={locale}
                  trueLayers={deformedMap?.trueLayers ?? null}
                  deformedLayers={activeDeformedLayers}
                  trueBoundary={deformedMap?.trueBoundary ?? null}
                  deformedBoundary={activeBoundary}
                  trueGridLines={deformedMap?.trueGridLines ?? null}
                  deformedGridLines={activeGridLines}
                  showWarpGrid={showWarpGrid}
                  landmarks={reconstruction.landmarks}
                  edgeResiduals={reconstruction.edgeResiduals}
                  morphT={0}
                  viewportBounds={viewportBounds}
                  camera={camera}
                  onCameraChange={setCamera}
                  hoveredLandmarkId={hoveredLandmarkId}
                  onHoverLandmark={setHoveredLandmarkId}
                  mapTheme={mapTheme}
                  showTrueGhost={false}
                  showVectors={false}
                  showUncertainty={false}
                  showMetro={showMetro}
                />
                <div className="map-attribution">
                  <span>{vectorMap?.attribution ?? '© OpenStreetMap contributors'} ({vectorMap?.license ?? 'ODbL 1.0'})</span>
                  <span className="mono">WGS84 Local Tangent Plane (km)</span>
                </div>
              </div>
            )}

            <div className="map-frame">
              <div className="map-frame-header">
                <strong>
                  {compareMode === 'overlay'
                    ? `${t.trueMapTitle} + ${t.mentalMapTitle}`
                    : t.mentalMapTitle}
                </strong>
                <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                  {morphPct}% · {tpsVariant === 'raw' ? 'TPS Raw' : 'TPS Smooth'}
                  {activeTpsSummary ? ` · median area ${activeTpsSummary.medianAreaRatio.toFixed(2)}×` : ''}
                </span>
              </div>
              <MapCanvas
                ref={rightMapRef}
                city={city}
                locale={locale}
                trueLayers={deformedMap?.trueLayers ?? null}
                deformedLayers={activeDeformedLayers}
                trueBoundary={deformedMap?.trueBoundary ?? null}
                deformedBoundary={activeBoundary}
                trueGridLines={deformedMap?.trueGridLines ?? null}
                deformedGridLines={activeGridLines}
                showWarpGrid={showWarpGrid}
                deformedLandmarkPositions={activeLandmarkPositions}
                landmarks={reconstruction.landmarks}
                edgeResiduals={reconstruction.edgeResiduals}
                morphT={morphPct / 100}
                viewportBounds={viewportBounds}
                camera={camera}
                onCameraChange={setCamera}
                hoveredLandmarkId={hoveredLandmarkId}
                onHoverLandmark={setHoveredLandmarkId}
                mapTheme={mapTheme}
                showTrueGhost={compareMode === 'overlay'}
                showVectors={showVectors}
                showUncertainty={showUncertainty}
                showMetro={showMetro}
                jacobianSummary={activeTpsSummary}
                showJacobian={showJacobian}
              />
              <div className="map-attribution">
                <span>{vectorMap?.attribution ?? '© OpenStreetMap contributors'}</span>
                {activeTpsSummary && (
                  <span className="mono">
                    det(J) ∈ [{activeTpsSummary.minDet.toFixed(2)}, {activeTpsSummary.maxDet.toFixed(2)}] · bending {activeTpsSummary.bendingEnergy.toFixed(1)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {mapTheme === 'cartographic' && (
            <div className="metro-legend" aria-label={t.themeCartographic}>
              <span className="metro-legend-item">
                <span className="map-fill-swatch" style={{ backgroundColor: '#cbe0ec', borderColor: '#6992aa' }} />
                {t.legendWater}
              </span>
              <span className="metro-legend-item">
                <span className="map-fill-swatch" style={{ backgroundColor: '#cde0c5', borderColor: '#88a484' }} />
                {t.legendGreen}
              </span>
              <span className="metro-legend-item">
                <span className="map-fill-swatch" style={{ backgroundColor: '#f1e2d3', borderColor: '#d0b094' }} />
                {t.legendCommercial}
              </span>
              <span className="metro-legend-item">
                <span className="map-fill-swatch" style={{ backgroundColor: '#ede4d2', borderColor: '#c4b498' }} />
                {t.legendCampus}
              </span>
              <span className="metro-legend-item">
                <span className="map-fill-swatch" style={{ backgroundColor: '#e6e5e0', borderColor: '#b0aea6' }} />
                {t.legendIndustrial}
              </span>
              <span className="metro-legend-item">
                <span className="metro-swatch" style={{ backgroundColor: '#d8ae68' }} />
                {t.legendMotorway}
              </span>
            </div>
          )}

          {showMetro && presentMetroLines.length > 0 && (
            <div className="metro-legend" aria-label={t.showMetro}>
              {presentMetroLines.map((line) => (
                <span key={line.id} className="metro-legend-item">
                  <span className="metro-swatch" style={{ backgroundColor: line.color }} />
                  {line.label[locale]}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 02: Distance Errors & Scatterplot */}
      <section className="section-block">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">{t.errorSectionTitle}</h2>
              <p className="section-lead">{t.errorSectionLead}</p>
            </div>
          </div>

          <div className="two-col-grid">
            <ScatterPlot
              city={city}
              locale={locale}
              t={t}
              edges={reconstruction.edgeResiduals}
              overallScaleFactor={reconstruction.overallScaleFactor}
            />

            <div className="data-table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t.tablePair}</th>
                    <th className="num">{t.tableEstimated}</th>
                    <th className="num">{t.tableTrue}</th>
                    <th className="num">{t.tableAbsErr}</th>
                    <th className="num">{t.tableRelErr}</th>
                    <th className="num">{t.tableMdsRes}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedResiduals.map((e) => {
                    const relPct = Math.round(e.relativeError * 100);
                    return (
                      <tr key={`${e.idA}-${e.idB}`}>
                        <td>
                          <div>
                            {nameById.get(e.idA)} — {nameById.get(e.idB)}
                          </div>
                          {e.isCrossBarrier && (
                            <span className="tag barrier" style={{ marginTop: 2 }}>
                              {city.barrier.name[locale]}
                            </span>
                          )}
                        </td>
                        <td className="num">{e.estimatedKm.toFixed(2)}</td>
                        <td className="num">{e.trueKm.toFixed(2)}</td>
                        <td className="num">
                          {e.perceptionErrorKm >= 0 ? '+' : ''}
                          {e.perceptionErrorKm.toFixed(2)}
                        </td>
                        <td className="num">
                          <span className={`tag ${relPct > 10 ? 'over' : relPct < -10 ? 'under' : ''}`}>
                            {relPct >= 0 ? '+' : ''}
                            {relPct}%
                          </span>
                        </td>
                        <td className="num" style={{ color: Math.abs(e.mdsResidualKm) > 0.4 ? 'var(--accent-terracotta)' : 'var(--ink-secondary)' }}>
                          {e.mdsResidualKm >= 0 ? '+' : ''}
                          {e.mdsResidualKm.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Section 03: Spatial Consistency & 2D Euclidean Embeddability */}
      <section className="section-block">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">{t.consistencyTitle}</h2>
              <p className="section-lead">{t.consistencyLead}</p>
            </div>
          </div>

          <div className="two-col-grid">
            <div>
              {embeddability.violatedTriangles.length === 0 ? (
                <div className="notice-banner info">{t.noViolations}</div>
              ) : (
                <>
                  {embeddability.violatedTriangles.slice(0, 4).map((v) => (
                    <TriangleDiagram
                      key={`${v.idA}-${v.idB}-${v.idC}`}
                      city={city}
                      locale={locale}
                      violation={v}
                    />
                  ))}
                  <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 12 }}>
                    {t.violationExplainer}
                  </p>
                </>
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--ink)', paddingTop: 18 }}>
              <div className="eyebrow" style={{ marginBottom: 8 }}>
                {t.embeddabilityTitle}
              </div>
              <p style={{ fontSize: 14, margin: '0 0 22px', color: 'var(--ink)' }}>
                {primaryDiagText}
              </p>

              <div className="meter-row">
                <div className="meter-head">
                  <span>{t.factorUnderConstrained}</span>
                  <span className="mono">{Math.round(embeddability.diagnosis.underConstrainedScore * 100)}%</span>
                </div>
                <div className="meter-track">
                  <div
                    className="meter-fill ochre"
                    style={{ width: `${Math.round(embeddability.diagnosis.underConstrainedScore * 100)}%` }}
                  />
                </div>
              </div>

              <div className="meter-row">
                <div className="meter-head">
                  <span>{t.factorNonEuclidean}</span>
                  <span className="mono">{Math.round(embeddability.diagnosis.nonEuclideanScore * 100)}%</span>
                </div>
                <div className="meter-track">
                  <div
                    className="meter-fill terracotta"
                    style={{ width: `${Math.round(embeddability.diagnosis.nonEuclideanScore * 100)}%` }}
                  />
                </div>
              </div>

              <div className="meter-row">
                <div className="meter-head">
                  <span>{t.factorNumerical}</span>
                  <span className="mono">{Math.round(embeddability.diagnosis.numericalErrorScore * 100)}%</span>
                </div>
                <div className="meter-track">
                  <div
                    className="meter-fill blue"
                    style={{ width: `${Math.round(embeddability.diagnosis.numericalErrorScore * 100)}%` }}
                  />
                </div>
              </div>

              <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--rule)', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                <div className="eyebrow" style={{ marginBottom: 8 }}>
                  {t.gramSpectrumNote}
                </div>
                <div className="mono" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>2D positive share: {Math.round(embeddability.gramTop2VarianceShare * 100)}%</div>
                  <div>Negative energy: {Math.round(embeddability.gramNegativeEnergyRatio * 100)}%</div>
                  <div>4-cliques checked: {embeddability.observed4CliquesCount}</div>
                  <div>Non-2D 4-cliques: {embeddability.nonEuclidean4CliqueCount}</div>
                  <div>SMACOF restarts: {reconstruction.restarts}</div>
                  <div>Stress spread: {reconstruction.multiStartStressSpread.toFixed(4)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 04: Personal Cognitive Report */}
      <section className="section-block" style={{ borderBottom: 'none' }}>
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">{t.reportTitle}</h2>
              <p className="section-lead">{t.reportLead}</p>
            </div>
          </div>

          <div className="insight-list">
            {report.insights.map((ins, idx) => {
              const formatted = formatInsight(ins, city, locale);
              return (
                <div key={ins.id} className="insight-item">
                  <span className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)', paddingTop: 6 }}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <p className="insight-text">{formatted.headline}</p>
                    <p className="insight-sub">{formatted.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <ShareStudioModal
        open={shareStudioOpen}
        onClose={() => setShareStudioOpen(false)}
        city={city}
        locale={locale}
        reconstruction={reconstruction}
        embeddability={embeddability}
        report={report}
        getTrueMapCanvas={getTrueMapCanvas}
        getMentalMapCanvas={getMentalMapCanvas}
        onRecordVideo={handleRecordMorphVideo}
        isRecordingVideo={isRecordingVideo}
        recordProgressPct={recordProgressPct}
        videoSupported={videoSupported}
      />
    </main>
  );
}
