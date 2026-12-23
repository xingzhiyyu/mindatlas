import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchCityVectorMap, submitAnonymousSession } from './api/client';
import { GroupResearchView } from './components/GroupResearchView';
import { Header, type AppView } from './components/Header';
import { LandingView } from './components/LandingView';
import { QuestionnaireView } from './components/QuestionnaireView';
import { ResultsView } from './components/ResultsView';
import { selectNextQuestion } from './core/adaptive';
import {
  HK_NON_METRIC_CASE_OBSERVATIONS,
  HK_NON_METRIC_CASE_PROFILE,
} from './data/caseStudies';
import { CITIES } from './data/cities';
import { TRANSLATIONS } from './i18n/translations';
import type {
  CityId,
  CityVectorMap,
  DistanceObservation,
  FamiliarityLevel,
  Locale,
  ParticipantProfile,
  ResponseStatus,
  SolverMode,
  TransportMode,
} from './types';
import { useAnalysisWorker } from './workers/useAnalysisWorker';

function createAnonymousSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>('zh-CN');
  const [view, setView] = useState<AppView>('landing');

  // Setup state
  const [cityId, setCityId] = useState<CityId>('hong-kong');
  const [familiarity, setFamiliarity] = useState<FamiliarityLevel>('familiar');
  const [longTermResident, setLongTermResident] = useState<boolean>(false);
  const [transportMode, setTransportMode] = useState<TransportMode>('transit');

  // Active experiment state
  const [profile, setProfile] = useState<ParticipantProfile | null>(null);
  const [observations, setObservations] = useState<DistanceObservation[]>([]);
  const [isCaseStudy, setIsCaseStudy] = useState(false);
  const [isSavedToGroup, setIsSavedToGroup] = useState(false);
  const [isSavingToGroup, setIsSavingToGroup] = useState(false);
  const [questionTarget, setQuestionTarget] = useState<number>(30);
  const [solverMode, setSolverMode] = useState<SolverMode>('topology-basin');
  const [vectorMap, setVectorMap] = useState<CityVectorMap | null>(null);

  const { analysis, isComputing, compute, reset } = useAnalysisWorker();

  const city = CITIES[profile?.cityId ?? cityId];
  const t = TRANSLATIONS[locale];

  // Preload OSM vector map for selected city
  useEffect(() => {
    let active = true;
    const activeCityId = profile?.cityId ?? cityId;
    fetchCityVectorMap(activeCityId).then((vmap) => {
      if (active) setVectorMap(vmap);
    });
    return () => {
      active = false;
    };
  }, [cityId, profile?.cityId]);

  const answeredCount = useMemo(
    () => observations.filter((o) => o.status === 'answered').length,
    [observations],
  );

  const nextQuestion = useMemo(() => {
    if (view !== 'quiz') return null;
    return selectNextQuestion(city, observations, analysis?.reconstruction ?? null);
  }, [view, city, observations, analysis?.reconstruction]);

  const triggerReconstruction = useCallback(
    async (
      targetCityId: CityId,
      obsList: DistanceObservation[],
      saveProfile?: ParticipantProfile | null,
      caseStudyMode = false,
      modeOverride?: SolverMode,
    ) => {
      setView('results');
      const vmap = (await fetchCityVectorMap(targetCityId)) ?? vectorMap;
      setVectorMap(vmap);
      compute(CITIES[targetCityId], obsList, vmap, modeOverride ?? solverMode);

      if (saveProfile && !caseStudyMode && obsList.filter((o) => o.status === 'answered').length >= 6) {
        setIsSavingToGroup(true);
        const ok = await submitAnonymousSession(saveProfile, obsList);
        setIsSavingToGroup(false);
        if (ok) setIsSavedToGroup(true);
      }
    },
    [compute, vectorMap, solverMode],
  );

  const handleStartExperiment = () => {
    const newProfile: ParticipantProfile = {
      sessionId: createAnonymousSessionId(),
      cityId,
      familiarity,
      longTermResident,
      transportMode,
    };
    setProfile(newProfile);
    setObservations([]);
    setIsCaseStudy(false);
    setIsSavedToGroup(false);
    setQuestionTarget(CITIES[cityId].defaultQuestionTarget);
    reset();
    setView('quiz');
  };

  const handleRunCaseStudy = () => {
    setCityId('hong-kong');
    setProfile(HK_NON_METRIC_CASE_PROFILE);
    setObservations(HK_NON_METRIC_CASE_OBSERVATIONS);
    setIsCaseStudy(true);
    setIsSavedToGroup(false);
    setQuestionTarget(24);
    reset();
    void triggerReconstruction('hong-kong', HK_NON_METRIC_CASE_OBSERVATIONS, null, true);
  };

  const handleSubmitAnswer = (payload: {
    estimatedKm: number | null;
    status: ResponseStatus;
    confidence: 1 | 2 | 3;
    responseTimeMs: number;
  }) => {
    if (!nextQuestion) return;
    const obs: DistanceObservation = {
      id: `obs-${Date.now()}-${observations.length + 1}`,
      landmarkA: nextQuestion.landmarkA,
      landmarkB: nextQuestion.landmarkB,
      estimatedKm: payload.estimatedKm,
      status: payload.status,
      confidence: payload.confidence,
      responseTimeMs: payload.responseTimeMs,
      questionOrder: observations.length + 1,
      timestamp: Date.now(),
    };

    const updated = [...observations, obs];
    setObservations(updated);
    setIsSavedToGroup(false);

    const newAnswered = updated.filter((o) => o.status === 'answered').length;
    const remaining = selectNextQuestion(city, updated, analysis?.reconstruction ?? null);

    if (newAnswered >= questionTarget || remaining === null) {
      void triggerReconstruction(city.id, updated, profile, isCaseStudy);
    }
  };

  const handleFinishNow = () => {
    void triggerReconstruction(city.id, observations, profile, isCaseStudy);
  };

  const handleChangeSolverMode = (mode: SolverMode) => {
    setSolverMode(mode);
    if (view === 'results' && observations.length > 0) {
      compute(city, observations, vectorMap, mode);
    }
  };

  const handleContinueAnswering = () => {
    setQuestionTarget(answeredCount + 8);
    setView('quiz');
  };

  const handleManualSaveToGroup = async () => {
    if (!profile || isCaseStudy) return;
    setIsSavingToGroup(true);
    const ok = await submitAnonymousSession(profile, observations);
    setIsSavingToGroup(false);
    if (ok) setIsSavedToGroup(true);
  };

  const handleRestart = () => {
    setProfile(null);
    setObservations([]);
    setIsCaseStudy(false);
    setIsSavedToGroup(false);
    reset();
    setView('landing');
  };

  return (
    <div className="app-shell">
      <Header
        view={view}
        locale={locale}
        t={t}
        onNavigate={(next) => {
          if (next === 'landing') {
            setView('landing');
          } else {
            setView(next);
          }
        }}
        onRunCaseStudy={handleRunCaseStudy}
        onChangeLocale={setLocale}
      />

      {view === 'landing' && (
        <LandingView
          locale={locale}
          t={t}
          cityId={cityId}
          familiarity={familiarity}
          longTermResident={longTermResident}
          transportMode={transportMode}
          onSelectCity={setCityId}
          onSelectFamiliarity={setFamiliarity}
          onSelectLongTerm={setLongTermResident}
          onSelectTransport={setTransportMode}
          onStart={handleStartExperiment}
          onRunCaseStudy={handleRunCaseStudy}
        />
      )}

      {view === 'quiz' && nextQuestion && (
        <QuestionnaireView
          city={city}
          locale={locale}
          t={t}
          question={nextQuestion}
          answeredCount={answeredCount}
          targetCount={questionTarget}
          canFinishEarly={answeredCount >= Math.min(8, city.minQuestionTarget)}
          onSubmitAnswer={handleSubmitAnswer}
          onFinishNow={handleFinishNow}
        />
      )}

      {view === 'results' && (
        <ResultsView
          city={city}
          locale={locale}
          t={t}
          analysis={analysis}
          vectorMap={vectorMap}
          isComputing={isComputing}
          isCaseStudy={isCaseStudy}
          isSavedToGroup={isSavedToGroup}
          isSavingToGroup={isSavingToGroup}
          canContinueAnswering={selectNextQuestion(city, observations) !== null}
          solverMode={solverMode}
          onChangeSolverMode={handleChangeSolverMode}
          onContinueAnswering={handleContinueAnswering}
          onSaveToGroup={handleManualSaveToGroup}
          onRestart={handleRestart}
        />
      )}

      {view === 'group' && (
        <GroupResearchView
          locale={locale}
          t={t}
          initialCityId={cityId}
        />
      )}

      <footer className="site-footer">
        <div className="container site-footer-inner">
          <span>{t.footerOsm}</span>
          <span>{t.footerPrivacy}</span>
        </div>
      </footer>
    </div>
  );
}
