import { ArrowRight, EyeOff, Map as MapIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { NextQuestionSelection } from '../core/adaptive';
import type { Translations } from '../i18n/translations';
import type { CityConfig, Locale, ResponseStatus } from '../types';

interface QuestionnaireViewProps {
  city: CityConfig;
  locale: Locale;
  t: Translations;
  question: NextQuestionSelection;
  answeredCount: number;
  targetCount: number;
  canFinishEarly: boolean;
  onSubmitAnswer: (payload: {
    estimatedKm: number | null;
    status: ResponseStatus;
    confidence: 1 | 2 | 3;
    responseTimeMs: number;
  }) => void;
  onFinishNow: () => void;
}

export function QuestionnaireView({
  city,
  locale,
  t,
  question,
  answeredCount,
  targetCount,
  canFinishEarly,
  onSubmitAnswer,
  onFinishNow,
}: QuestionnaireViewProps) {
  const [rawValue, setRawValue] = useState('');
  const [confidence, setConfidence] = useState<1 | 2 | 3>(2);
  const [validationError, setValidationError] = useState<string | null>(null);
  const shownAtRef = useRef<number>(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);

  const lmA = city.landmarks.find((l) => l.id === question.landmarkA)!;
  const lmB = city.landmarks.find((l) => l.id === question.landmarkB)!;

  useEffect(() => {
    setRawValue('');
    setConfidence(2);
    setValidationError(null);
    shownAtRef.current = Date.now();
    inputRef.current?.focus();
  }, [question.landmarkA, question.landmarkB]);

  const progressPct = Math.min(100, Math.round((answeredCount / Math.max(1, targetCount)) * 100));

  const phaseText =
    question.phase === 'connectivity'
      ? t.quizPhaseConnectivity
      : question.phase === 'rigidity'
        ? t.quizPhaseRigidity
        : t.quizPhaseRefinement;

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = rawValue.trim().replace(',', '.');
    const num = Number(cleaned);
    if (!cleaned || !Number.isFinite(num) || num <= 0 || num > 500) {
      setValidationError(t.quizInvalidNumber);
      return;
    }
    onSubmitAnswer({
      estimatedKm: num,
      status: 'answered',
      confidence,
      responseTimeMs: Date.now() - shownAtRef.current,
    });
  };

  const handleSkip = (status: Exclude<ResponseStatus, 'answered'>) => {
    onSubmitAnswer({
      estimatedKm: null,
      status,
      confidence: 1,
      responseTimeMs: Date.now() - shownAtRef.current,
    });
  };

  return (
    <main className="quiz-stage">
      <div className="container-narrow">
        <div className="quiz-meta-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <EyeOff size={13} />
            {t.quizBlindNotice} · {city.name[locale]}
          </span>
          <span>
            {t.quizProgressLabel}:{' '}
            <strong style={{ color: 'var(--ink)' }}>
              {answeredCount} / {targetCount}
            </strong>
          </span>
        </div>

        <div className="quiz-progress-bar" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="quiz-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="eyebrow" style={{ marginBottom: 12 }}>
          {phaseText}
        </div>

        <div className="landmark-pair-display">
          <div className="landmark-name-big">{lmA.name[locale]}</div>
          <div className="pair-divider" aria-hidden="true">
            <div className="pair-line" />
            <span>? km</span>
          </div>
          <div className="landmark-name-big landmark-name-right">{lmB.name[locale]}</div>
        </div>

        <form onSubmit={handleConfirm}>
          <p style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 500 }}>
            {t.quizQuestionPrompt}
          </p>
          <p style={{ margin: '0 0 22px', fontSize: 13, color: 'var(--ink-secondary)' }}>
            {t.quizStraightLineHint}
          </p>

          <div className="distance-input-row">
            <input
              ref={inputRef}
              type="text"
              inputMode="decimal"
              className="distance-input"
              placeholder="0.0"
              value={rawValue}
              onChange={(e) => {
                setRawValue(e.target.value);
                setValidationError(null);
              }}
              aria-label={t.quizQuestionPrompt}
              autoComplete="off"
            />
            <span className="distance-unit">km</span>
          </div>

          {validationError && (
            <p style={{ color: 'var(--accent-terracotta)', fontSize: 13, margin: '-10px 0 16px' }}>
              {validationError}
            </p>
          )}

          <div style={{ marginTop: 18 }}>
            <div className="field-label" style={{ marginBottom: 8 }}>
              {t.quizConfidence}
            </div>
            <div className="segmented-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)', maxWidth: 380 }}>
              {([1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`segmented-btn ${confidence === lvl ? 'active' : ''}`}
                  onClick={() => setConfidence(lvl)}
                >
                  {lvl === 1 ? t.confidenceLow : lvl === 2 ? t.confidenceMed : t.confidenceHigh}
                </button>
              ))}
            </div>
          </div>

          <div className="quiz-controls-row">
            <button type="submit" className="btn-primary">
              {t.quizSubmit}
              <ArrowRight size={15} />
            </button>

            {canFinishEarly && (
              <button type="button" className="btn-secondary" onClick={onFinishNow}>
                <MapIcon size={15} />
                {t.quizGenerateNow} ({answeredCount})
              </button>
            )}
          </div>
        </form>

        <div className="skip-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => handleSkip('unknown_a')}
          >
            {t.quizUnknownA}「{lmA.name[locale]}」
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => handleSkip('unknown_b')}
          >
            {t.quizUnknownB}「{lmB.name[locale]}」
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => handleSkip('unknown_both')}
          >
            {t.quizUnknownBoth}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => handleSkip('no_idea')}
          >
            {t.quizNoIdea}
          </button>
        </div>
      </div>
    </main>
  );
}
