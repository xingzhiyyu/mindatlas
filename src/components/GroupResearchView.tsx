import { AlertTriangle, Download, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchCityVectorMap, fetchGroupStudy, type GroupStudyApiResponse } from '../api/client';
import { buildDeformedMapBundle } from '../core/tps';
import { CITIES, CITY_ORDER } from '../data/cities';
import { getPresentMetroLines } from '../data/metroColors';
import type { Translations } from '../i18n/translations';
import type { CityId, CityVectorMap, GroupAggregationResult, Locale, MapTheme, SolverMode } from '../types';
import { renderGroupPoster } from '../utils/sharePoster';
import {
  DEFAULT_CAMERA,
  MapCanvas,
  computeSharedViewportBounds,
  type MapCamera,
  type MapCanvasHandle,
} from './MapCanvas';

interface GroupResearchViewProps {
  locale: Locale;
  t: Translations;
  initialCityId: CityId;
}

type ComparisonKey = 'all' | 'local-vs-visitor' | 'long-vs-short' | 'transit-vs-driving' | 'familiarity';

export function GroupResearchView({ locale, t, initialCityId }: GroupResearchViewProps) {
  const [cityId, setCityId] = useState<CityId>(initialCityId);
  const [comparison, setComparison] = useState<ComparisonKey>('all');
  const [aggMethod, setAggMethod] = useState<'raw' | 'aligned'>('raw');
  const [solverMode, setSolverMode] = useState<SolverMode>('topology-basin');
  const [showMetro, setShowMetro] = useState(true);
  const [showWarpGrid, setShowWarpGrid] = useState(true);
  const [mapTheme, setMapTheme] = useState<MapTheme>('cartographic');
  const [camera, setCamera] = useState<MapCamera>(DEFAULT_CAMERA);
  const [hoveredLandmarkId, setHoveredLandmarkId] = useState<string | null>(null);
  const [data, setData] = useState<GroupStudyApiResponse | null>(null);

  useEffect(() => {
    setCamera(DEFAULT_CAMERA);
    setHoveredLandmarkId(null);
  }, [cityId]);
  const [vectorMap, setVectorMap] = useState<CityVectorMap | null>(null);
  const [loading, setLoading] = useState(true);

  const city = CITIES[cityId];

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchGroupStudy(cityId, comparison, solverMode), fetchCityVectorMap(cityId)]).then(
      ([groupResp, vmap]) => {
        if (!active) return;
        setData(groupResp);
        setVectorMap(vmap);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [cityId, comparison, solverMode]);

  const cohorts = data?.cohorts ?? [];
  const anySmall = cohorts.some((c) => c.result.sessionCount > 0 && c.result.isStatisticallySmall);
  const presentMetroLines = useMemo(() => {
    if (!vectorMap) return [];
    return getPresentMetroLines(cityId, vectorMap.layers.railways);
  }, [cityId, vectorMap]);

  return (
    <main className="section-block" style={{ borderBottom: 'none' }}>
      <div className="container">
        <div className="section-header">
          <div>
            <div className="eyebrow">COLLECTIVE COGNITIVE CARTOGRAPHY · SQLITE DATASET</div>
            <h1 className="section-title" style={{ fontSize: 36 }}>
              {t.groupTitle}
            </h1>
            <p className="section-lead">{t.groupLead}</p>
          </div>
          {data && (
            <span className="tag">
              <Users size={11} style={{ marginRight: 5, verticalAlign: 'middle' }} />
              {city.name[locale]}: N = {data.totalSessions}
            </span>
          )}
        </div>

        {/* City & Comparison Controls */}
        <div className="map-toolbar" style={{ paddingBottom: 18, borderBottom: '1px solid var(--rule)' }}>
          <div className="toolbar-group">
            {CITY_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                className={`toggle-pill ${cityId === id ? 'active' : ''}`}
                onClick={() => setCityId(id)}
              >
                {CITIES[id].name[locale]}
                {data?.countsByCity[id] ? ` (${data.countsByCity[id]})` : ''}
              </button>
            ))}
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              className={`toggle-pill ${aggMethod === 'raw' ? 'active' : ''}`}
              onClick={() => setAggMethod('raw')}
            >
              {t.aggMethodRaw}
            </button>
            <button
              type="button"
              className={`toggle-pill ${aggMethod === 'aligned' ? 'active' : ''}`}
              onClick={() => setAggMethod('aligned')}
            >
              {t.aggMethodAligned}
            </button>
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
          </div>
        </div>

        <div className="map-toolbar" style={{ marginBottom: 24 }}>
          <div className="toolbar-group">
            <span className="eyebrow" style={{ marginRight: 6 }}>
              {t.groupComparisonLabel}:
            </span>
            {(
              [
                ['all', t.compAll],
                ['local-vs-visitor', t.compLocalVsVisitor],
                ['long-vs-short', t.compLongVsShort],
                ['transit-vs-driving', t.compTransitVsDriving],
                ['familiarity', t.compFamiliarity],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`toggle-pill ${comparison === key ? 'active' : ''}`}
                onClick={() => setComparison(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="toolbar-group">
            <span className="eyebrow" style={{ marginRight: 4 }}>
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
                onClick={() => setSolverMode(mode)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {anySmall && (
          <div className="notice-banner" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 3 }} />
            <div>{t.groupSmallSampleWarning}</div>
          </div>
        )}

        {loading ? (
          <p className="mono" style={{ color: 'var(--ink-muted)', padding: '36px 0' }}>
            Loading collective dataset…
          </p>
        ) : (
          <div className={`map-comparison-grid ${cohorts.length === 1 ? 'single' : ''}`}>
            {cohorts.map((cohort) => (
              <CohortMapPanel
                key={cohort.key}
                city={city}
                locale={locale}
                t={t}
                cohortLabel={t.cohortNames[cohort.label] ?? cohort.label}
                result={cohort.result}
                vectorMap={vectorMap}
                aggMethod={aggMethod}
                showMetro={showMetro}
                showWarpGrid={showWarpGrid}
                mapTheme={mapTheme}
                camera={camera}
                onCameraChange={setCamera}
                hoveredLandmarkId={hoveredLandmarkId}
                onHoverLandmark={setHoveredLandmarkId}
              />
            ))}
          </div>
        )}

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
    </main>
  );
}

interface CohortMapPanelProps {
  city: (typeof CITIES)[CityId];
  locale: Locale;
  t: Translations;
  cohortLabel: string;
  result: GroupAggregationResult;
  vectorMap: CityVectorMap | null;
  aggMethod: 'raw' | 'aligned';
  showMetro: boolean;
  showWarpGrid: boolean;
  mapTheme: MapTheme;
  camera: MapCamera;
  onCameraChange: (c: MapCamera) => void;
  hoveredLandmarkId: string | null;
  onHoverLandmark: (id: string | null) => void;
}

function CohortMapPanel({
  city,
  locale,
  t,
  cohortLabel,
  result,
  vectorMap,
  aggMethod,
  showMetro,
  showWarpGrid,
  mapTheme,
  camera,
  onCameraChange,
  hoveredLandmarkId,
  onHoverLandmark,
}: CohortMapPanelProps) {
  const bundle = useMemo(() => {
    if (!vectorMap) return null;
    if (aggMethod === 'raw' && result.rawDistanceMap) {
      return buildDeformedMapBundle(city, vectorMap, result.rawDistanceMap.landmarks, {
        rawLambda: 1e-4,
        smoothLambda: 0.15,
      });
    }
    if (aggMethod === 'aligned' && result.alignedIndividualCount > 0) {
      const pseudoLandmarks = result.alignedIndividualStats.map((s) => ({
        id: s.id,
        truePos: s.truePos,
        mentalPos: s.meanPos,
        displacement: { x: s.meanPos.x - s.truePos.x, y: s.meanPos.y - s.truePos.y },
        displacementKm: Math.hypot(s.meanPos.x - s.truePos.x, s.meanPos.y - s.truePos.y),
        uncertaintyKm: s.uncertaintyKm,
        degree: s.sampleCount,
        constraintLevel: (s.sampleCount > 0 ? 'well-constrained' : 'unobserved') as
          | 'well-constrained'
          | 'unobserved',
      }));
      return buildDeformedMapBundle(city, vectorMap, pseudoLandmarks, {
        rawLambda: 1e-4,
        smoothLambda: 0.2,
      });
    }
    return null;
  }, [city, vectorMap, aggMethod, result]);

  const landmarks = useMemo(() => {
    if (aggMethod === 'raw' && result.rawDistanceMap) {
      return result.rawDistanceMap.landmarks;
    }
    return result.alignedIndividualStats.map((s) => ({
      id: s.id,
      truePos: s.truePos,
      mentalPos: s.meanPos,
      displacement: { x: s.meanPos.x - s.truePos.x, y: s.meanPos.y - s.truePos.y },
      displacementKm: Math.hypot(s.meanPos.x - s.truePos.x, s.meanPos.y - s.truePos.y),
      uncertaintyKm: s.uncertaintyKm,
      degree: s.sampleCount,
      constraintLevel: (s.sampleCount > 0 ? 'well-constrained' : 'unobserved') as
        | 'well-constrained'
        | 'unobserved',
    }));
  }, [aggMethod, result]);

  const viewportBounds = useMemo(
    () =>
      computeSharedViewportBounds(
        landmarks,
        bundle?.trueLayers ?? null,
        bundle?.smoothDeformedLayers ?? null,
        bundle?.trueBoundary ?? null,
        bundle?.smoothDeformedBoundary ?? null,
      ),
    [landmarks, bundle],
  );

  const mapRef = useRef<MapCanvasHandle | null>(null);

  const hasMap =
    (aggMethod === 'raw' && result.rawDistanceMap !== null) ||
    (aggMethod === 'aligned' && result.alignedIndividualCount > 0);

  const handleDownloadGroupPoster = () => {
    const src = mapRef.current?.getCanvas();
    if (!src) return;
    const poster = renderGroupPoster({
      city,
      locale,
      cohortLabel,
      sessionCount: result.sessionCount,
      edgeCount: result.totalAnsweredEdges,
      scaleFactor:
        aggMethod === 'raw' && result.rawDistanceMap
          ? result.rawDistanceMap.overallScaleFactor
          : result.meanIndividualScale,
      stress1: aggMethod === 'raw' && result.rawDistanceMap ? result.rawDistanceMap.stress1 : null,
      mapCanvas: src,
    });
    const url = poster.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindatlas-${city.id}-group-poster-3x4.png`;
    a.click();
  };

  return (
    <div className="map-frame">
      <div className="map-frame-header">
        <div>
          <strong>{cohortLabel}</strong>
          <span className="mono" style={{ marginLeft: 10, color: 'var(--ink-muted)' }}>
            N = {result.sessionCount}
            {result.isStatisticallySmall && result.sessionCount > 0 ? ' (small sample)' : ''}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="mono" style={{ color: 'var(--ink-secondary)' }}>
            {aggMethod === 'raw' && result.rawDistanceMap
              ? `scale ${result.rawDistanceMap.overallScaleFactor.toFixed(2)}× · stress ${result.rawDistanceMap.stress1.toFixed(3)}`
              : result.meanIndividualScale !== null
                ? `mean scale ${result.meanIndividualScale.toFixed(2)}× ± ${(result.scaleStdDev ?? 0).toFixed(2)}`
                : '—'}
          </div>
          {hasMap && (
            <button
              type="button"
              className="toggle-pill"
              onClick={handleDownloadGroupPoster}
              style={{ padding: '4px 9px', fontSize: 11.5 }}
            >
              <Download size={12} />
              {locale === 'en' ? '3:4 Poster' : locale === 'ja' ? '3:4 ポスター' : '3:4 海报'}
            </button>
          )}
        </div>
      </div>

      {!hasMap ? (
        <div style={{ padding: '56px 24px', textAlign: 'center', color: 'var(--ink-secondary)', fontSize: 13.5 }}>
          {t.groupEmptyState}
        </div>
      ) : (
        <MapCanvas
          ref={mapRef}
          city={city}
          locale={locale}
          trueLayers={bundle?.trueLayers ?? null}
          deformedLayers={bundle?.smoothDeformedLayers ?? null}
          trueBoundary={bundle?.trueBoundary ?? null}
          deformedBoundary={bundle?.smoothDeformedBoundary ?? null}
          trueGridLines={bundle?.trueGridLines ?? null}
          deformedGridLines={bundle?.smoothDeformedGridLines ?? null}
          showWarpGrid={showWarpGrid}
          deformedLandmarkPositions={bundle?.smoothLandmarkPositions ?? null}
          landmarks={landmarks}
          edgeResiduals={result.rawDistanceMap?.edgeResiduals ?? []}
          morphT={1}
          viewportBounds={viewportBounds}
          camera={camera}
          onCameraChange={onCameraChange}
          hoveredLandmarkId={hoveredLandmarkId}
          onHoverLandmark={onHoverLandmark}
          mapTheme={mapTheme}
          showTrueGhost={true}
          showVectors={aggMethod === 'raw'}
          showUncertainty={aggMethod === 'raw'}
          showMetro={showMetro}
          groupEllipses={aggMethod === 'aligned' ? result.alignedIndividualStats : undefined}
        />
      )}

      <div className="map-attribution">
        <span>
          {t.groupSessionsCount}: {result.sessionCount} · {t.groupAlignedCount}:{' '}
          {result.alignedIndividualCount} · edges: {result.totalAnsweredEdges}
        </span>
        <span>© OpenStreetMap contributors</span>
      </div>
    </div>
  );
}
