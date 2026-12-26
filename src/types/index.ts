export type Locale = 'zh-CN' | 'zh-HK' | 'en' | 'ja';

export type LocalizedText = Record<Locale, string>;

export type CityId =
  | 'hong-kong'
  | 'beijing'
  | 'shanghai'
  | 'guangzhou'
  | 'shenzhen'
  | 'chengdu'
  | 'tokyo'
  | 'osaka';

export type CentralityZone = 'core' | 'inner' | 'outer';

export interface Landmark {
  id: string;
  name: LocalizedText;
  lat: number;
  lng: number;
  region: string;
  barrierSide: string;
  zone: CentralityZone;
  /** Higher value = more iconic anchor landmark */
  prominence: number;
}

export interface CityBarrierInfo {
  id: string;
  name: LocalizedText;
  sideA: string[];
  sideB: string[];
}

export interface CityConfig {
  id: CityId;
  name: LocalizedText;
  subtitle: LocalizedText;
  center: { lat: number; lng: number };
  /** [south, west, north, east] */
  bbox: [number, number, number, number];
  defaultQuestionTarget: number;
  minQuestionTarget: number;
  barrier: CityBarrierInfo;
  landmarks: Landmark[];
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ProjectedLandmark {
  id: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
}

export type FamiliarityLevel = 'visitor' | 'occasional' | 'familiar' | 'local';
export type TransportMode = 'transit' | 'driving' | 'walking_cycling' | 'mixed';

export interface ParticipantProfile {
  sessionId: string;
  cityId: CityId;
  familiarity: FamiliarityLevel;
  longTermResident: boolean;
  transportMode: TransportMode;
}

export type ResponseStatus =
  | 'answered'
  | 'unknown_a'
  | 'unknown_b'
  | 'unknown_both'
  | 'no_idea';

export interface DistanceObservation {
  id: string;
  landmarkA: string;
  landmarkB: string;
  estimatedKm: number | null;
  status: ResponseStatus;
  confidence: 1 | 2 | 3; // 1=low, 2=medium, 3=high
  responseTimeMs: number;
  questionOrder: number;
  timestamp: number;
}

export interface DistancePairEdge {
  i: number;
  j: number;
  idA: string;
  idB: string;
  estimatedKm: number;
  trueKm: number;
  weight: number;
  confidence: number;
}

export interface GraphConnectivity {
  totalLandmarks: number;
  observedLandmarks: number;
  observedEdges: number;
  possibleEdges: number;
  density: number;
  components: string[][];
  isConnected: boolean;
  isolatedIds: string[];
  /** Landmarks with degree < 2 (cannot be triangulated in 2D) */
  underConstrainedIds: string[];
  /** Landmarks with degree === 2 (hinge / reflection ambiguity in 2D) */
  weaklyConstrainedIds: string[];
  /** Bridge edges whose removal disconnects the graph */
  bridges: Array<[string, string]>;
  /** Average degree of observed landmarks */
  averageDegree: number;
  /** Whether the main component has enough edges for generic 2D rigidity (m >= 2n - 3 and min deg >= 2) */
  isGeometricallySufficient: boolean;
}

export interface EdgeResidual {
  idA: string;
  idB: string;
  estimatedKm: number;
  reconstructedKm: number;
  trueKm: number;
  /** reconstructedKm - estimatedKm */
  mdsResidualKm: number;
  /** estimatedKm - trueKm */
  perceptionErrorKm: number;
  /** (estimatedKm - trueKm) / trueKm */
  relativeError: number;
  isCrossBarrier: boolean;
  zonePair: 'core' | 'periphery' | 'mixed';
}

export interface ReconstructedLandmark {
  id: string;
  truePos: Point2D;
  /** Aligned mental position in km (rigid Procrustes, NO scaling) */
  mentalPos: Point2D;
  /** Displacement vector (mentalPos - truePos) */
  displacement: Point2D;
  displacementKm: number;
  /** Multi-start positional spread (std dev in km) + structural constraint penalty */
  uncertaintyKm: number;
  degree: number;
  constraintLevel: 'well-constrained' | 'weakly-constrained' | 'under-constrained' | 'unobserved';
}

export interface ProcrustesResult {
  aligned: Point2D[];
  rotationMatrix: [[number, number], [number, number]];
  translation: Point2D;
  wasReflected: boolean;
  /** Optimal isotropic scale ratio (computed diagnostically; NOT applied to aligned coords!) */
  diagnosticScaleRatio: number;
  rmsdKm: number;
}

export type SolverMode = 'pure-stress' | 'topology-basin' | 'weak-prior';

export interface ReconstructionResult {
  cityId: CityId;
  solverMode: SolverMode;
  landmarks: ReconstructedLandmark[];
  edgeResiduals: EdgeResidual[];
  connectivity: GraphConnectivity;
  /** Raw weighted stress: sum w_ij (||p_i - p_j|| - d_ij)^2 */
  rawStress: number;
  /** Kruskal Stress-1: sqrt(sum w (dhat - d)^2 / sum w d^2) */
  stress1: number;
  /** Root-mean-square MDS fitting residual in km */
  rmseFitKm: number;
  converged: boolean;
  iterations: number;
  restarts: number;
  /** Spread of best vs median multi-start stress (measures numerical optimization stability) */
  multiStartStressSpread: number;
  procrustes: ProcrustesResult;
  /** Overall ratio median(estimated / true) */
  overallScaleFactor: number;
  /** Mean absolute error in km */
  meanAbsErrorKm: number;
  /** Mean signed error in km */
  meanSignedErrorKm: number;
  /** Median relative error */
  medianRelativeError: number;
}

export interface TriangleViolation {
  idA: string;
  idB: string;
  idC: string;
  /** Longest side */
  longEdge: { from: string; to: string; distKm: number };
  /** Two shorter sides */
  shortEdge1: { from: string; to: string; distKm: number };
  shortEdge2: { from: string; to: string; distKm: number };
  /** longEdge - (shortEdge1 + shortEdge2) > 0 */
  excessKm: number;
  /** Ratio longEdge / (shortEdge1 + shortEdge2) > 1 */
  violationRatio: number;
}

export interface EmbeddabilityAnalysis {
  observedTrianglesCount: number;
  violatedTriangles: TriangleViolation[];
  violationRate: number;
  observed4CliquesCount: number;
  /** Fraction of 4-cliques whose Cayley-Menger determinant indicates non-2D-Euclidean geometry */
  nonEuclidean4CliqueCount: number;
  /** Eigenvalues of centered Gram matrix on largest complete/imputed core */
  gramPositiveRatio: number;
  gramTop2VarianceShare: number;
  gramNegativeEnergyRatio: number;
  /** Explicit attribution separating the 3 sources of error */
  diagnosis: {
    underConstrainedScore: number; // 0-1
    nonEuclideanScore: number; // 0-1
    numericalErrorScore: number; // 0-1
    primaryFactor: 'under-constrained' | 'non-euclidean' | 'numerical' | 'well-embedded';
  };
}

export interface MapFeature {
  name: string;
  kind: string;
  closed: boolean;
  coords: [number, number][]; // [lng, lat]
  color?: string;
}

export type MapTheme = 'cartographic' | 'minimal';

export interface CityVectorMap {
  cityId: CityId;
  bbox: [number, number, number, number];
  attribution: string;
  license: string;
  source: string;
  fetchedAt: string;
  hasOcean?: boolean;
  layers: {
    boundary?: MapFeature[];
    landPolygons?: MapFeature[];
    landcover?: MapFeature[];
    coastlines: MapFeature[];
    rivers: MapFeature[];
    waterBodies: MapFeature[];
    roads: MapFeature[];
    railways: MapFeature[];
    parks: MapFeature[];
    districts: MapFeature[];
  };
}

export interface ProjectedFeature {
  name: string;
  kind: string;
  closed: boolean;
  points: Point2D[];
  color?: string;
}

export interface ProjectedMapLayers {
  hasOcean?: boolean;
  boundary: ProjectedFeature[];
  landPolygons: ProjectedFeature[];
  landcover: ProjectedFeature[];
  coastlines: ProjectedFeature[];
  rivers: ProjectedFeature[];
  waterBodies: ProjectedFeature[];
  roads: ProjectedFeature[];
  railways: ProjectedFeature[];
  parks: ProjectedFeature[];
  districts: ProjectedFeature[];
}

export interface JacobianCell {
  x: number;
  y: number;
  det: number;
  /** Stretch ratio = sqrt(max(|det|, eps)) */
  areaRatio: number;
  /** Anisotropy = singular_max / singular_min */
  anisotropy: number;
  folded: boolean;
}

export interface TPSDeformationSummary {
  lambda: number;
  controlPointCount: number;
  bendingEnergy: number;
  gridCols: number;
  gridRows: number;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  cells: JacobianCell[];
  foldedCellCount: number;
  foldedFraction: number;
  minDet: number;
  maxDet: number;
  medianAreaRatio: number;
  hasSevereFolding: boolean;
}

export interface DeformedMapBundle {
  trueLayers: ProjectedMapLayers;
  rawDeformedLayers: ProjectedMapLayers;
  smoothDeformedLayers: ProjectedMapLayers;
  /** Closed city outer administrative silhouette polygon(s) (subdivided & TPS-warped) */
  trueBoundary: Point2D[][];
  rawDeformedBoundary: Point2D[][];
  smoothDeformedBoundary: Point2D[][];
  /** D'Arcy Thompson transformation graticule lines (true vs TPS-warped) */
  trueGridLines: Point2D[][];
  rawDeformedGridLines: Point2D[][];
  smoothDeformedGridLines: Point2D[][];
  /** Exact TPS-transformed landmark coordinates matching each deformed layer */
  rawLandmarkPositions: Record<string, Point2D>;
  smoothLandmarkPositions: Record<string, Point2D>;
  rawSummary: TPSDeformationSummary;
  smoothSummary: TPSDeformationSummary;
}

export interface ReportInsight {
  id: string;
  kind: 'barrier' | 'scale' | 'center-periphery' | 'extreme' | 'consistency' | 'distortion' | 'insufficient';
  severity: 'info' | 'notable' | 'warning';
  params: Record<string, string | number>;
}

export interface CognitiveReport {
  cityId: CityId;
  observedEdges: number;
  observedLandmarks: number;
  totalLandmarks: number;
  hasEnoughData: boolean;
  overallScalePct: number; // e.g., +22 or -15
  barrierEffect: {
    sufficient: boolean;
    pairCount: number;
    meanRatio: number;
    pctDiff: number;
  };
  centerVsPeriphery: {
    sufficient: boolean;
    corePairCount: number;
    peripheryPairCount: number;
    coreMeanRatio: number;
    peripheryMeanRatio: number;
  };
  mostOverestimated: EdgeResidual | null;
  mostUnderestimated: EdgeResidual | null;
  insights: ReportInsight[];
}

export interface FullAnalysisBundle {
  reconstruction: ReconstructionResult;
  embeddability: EmbeddabilityAnalysis;
  report: CognitiveReport;
  deformedMap: DeformedMapBundle | null;
}

export interface GroupSessionRecord {
  sessionId: string;
  cityId: CityId;
  familiarity: FamiliarityLevel;
  longTermResident: boolean;
  transportMode: TransportMode;
  createdAt: string;
  observations: Array<{
    landmarkA: string;
    landmarkB: string;
    estimatedKm: number | null;
    status: ResponseStatus;
    confidence: 1 | 2 | 3;
    responseTimeMs: number;
    questionOrder: number;
  }>;
}

export interface GroupAlignedLandmarkStat {
  id: string;
  truePos: Point2D;
  meanPos: Point2D;
  stdX: number;
  stdY: number;
  sampleCount: number;
  uncertaintyKm: number;
}

export interface GroupAggregationResult {
  cityId: CityId;
  cohortLabel: string;
  sessionCount: number;
  totalAnsweredEdges: number;
  isStatisticallySmall: boolean;
  /** Method 1: Aggregate pairwise distances (median) -> single MDS map */
  rawDistanceMap: ReconstructionResult | null;
  /** Method 2: Reconstruct each individual, Procrustes-align (no scale) -> aggregate positions */
  alignedIndividualStats: GroupAlignedLandmarkStat[];
  alignedIndividualCount: number;
  meanIndividualScale: number | null;
  scaleStdDev: number | null;
}
