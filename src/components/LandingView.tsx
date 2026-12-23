import { ArrowRight, Compass } from 'lucide-react';
import { CITIES, CITY_ORDER } from '../data/cities';
import type { Translations } from '../i18n/translations';
import type { CityId, FamiliarityLevel, Locale, TransportMode } from '../types';

interface LandingViewProps {
  locale: Locale;
  t: Translations;
  cityId: CityId;
  familiarity: FamiliarityLevel;
  longTermResident: boolean;
  transportMode: TransportMode;
  onSelectCity: (id: CityId) => void;
  onSelectFamiliarity: (f: FamiliarityLevel) => void;
  onSelectLongTerm: (v: boolean) => void;
  onSelectTransport: (m: TransportMode) => void;
  onStart: () => void;
  onRunCaseStudy: () => void;
}

const FAMILIARITY_ORDER: FamiliarityLevel[] = ['visitor', 'occasional', 'familiar', 'local'];
const TRANSPORT_ORDER: TransportMode[] = ['transit', 'driving', 'walking_cycling', 'mixed'];

export function LandingView({
  locale,
  t,
  cityId,
  familiarity,
  longTermResident,
  transportMode,
  onSelectCity,
  onSelectFamiliarity,
  onSelectLongTerm,
  onSelectTransport,
  onStart,
  onRunCaseStudy,
}: LandingViewProps) {
  return (
    <main>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <div className="eyebrow">{t.heroEyebrow}</div>
            <h1 className="hero-title">MindAtlas</h1>
            <p className="hero-tagline-zh">
              {locale === 'zh-HK' ? '你以為的世界。' : '你以为的世界。'}
            </p>
            <p className="hero-tagline-en">The world as you imagine it.</p>
            <p className="hero-subtitle">{t.heroSubtitle}</p>
            <p className="hero-note">{t.heroNote}</p>
          </div>

          <div className="setup-panel">
            <div className="field-group">
              <label className="field-label">{t.selectCity}</label>
              <div className="city-list" role="radiogroup" aria-label={t.selectCity}>
                {CITY_ORDER.map((id) => {
                  const city = CITIES[id];
                  const selected = id === cityId;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`city-row ${selected ? 'selected' : ''}`}
                      onClick={() => onSelectCity(id)}
                    >
                      <div>
                        <span className="city-row-name">{city.name[locale]}</span>
                        <span className="city-row-sub">{city.subtitle[locale]}</span>
                      </div>
                      <span className="city-row-meta">
                        {city.landmarks.length} {t.landmarksCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">{t.selectFamiliarity}</label>
              <div className="segmented-row">
                {FAMILIARITY_ORDER.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={`segmented-btn ${familiarity === lvl ? 'active' : ''}`}
                    onClick={() => onSelectFamiliarity(lvl)}
                  >
                    {t.familiarityLabels[lvl]}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">{t.longTermResident}</label>
              <div className="segmented-row cols-2">
                <button
                  type="button"
                  className={`segmented-btn ${longTermResident ? 'active' : ''}`}
                  onClick={() => onSelectLongTerm(true)}
                >
                  {t.yes}
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${!longTermResident ? 'active' : ''}`}
                  onClick={() => onSelectLongTerm(false)}
                >
                  {t.no}
                </button>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label">{t.primaryTransport}</label>
              <div className="segmented-row">
                {TRANSPORT_ORDER.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`segmented-btn ${transportMode === mode ? 'active' : ''}`}
                    onClick={() => onSelectTransport(mode)}
                  >
                    {t.transportLabels[mode]}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn-primary btn-full"
              onClick={onStart}
            >
              {t.startExperiment} — {CITIES[cityId].name[locale]}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>

      <section className="container">
        <div className="method-strip">
          <div className="method-item">
            <div className="eyebrow">01 · PROTOCOL</div>
            <h3>{t.method1Title}</h3>
            <p>{t.method1Desc}</p>
          </div>
          <div className="method-item">
            <div className="eyebrow">02 · RECONSTRUCTION</div>
            <h3>{t.method2Title}</h3>
            <p>{t.method2Desc}</p>
          </div>
          <div className="method-item">
            <div className="eyebrow">03 · DEFORMATION</div>
            <h3>{t.method3Title}</h3>
            <p>{t.method3Desc}</p>
          </div>
        </div>

        <div className="case-banner">
          <div>
            <div className="eyebrow">REPRODUCIBLE TEST CASE · HK</div>
            <h3 className="serif" style={{ fontSize: 22, margin: '4px 0 6px' }}>
              {t.caseBannerTitle}
            </h3>
            <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: 13.5, maxWidth: 720 }}>
              {t.caseBannerDesc}
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={onRunCaseStudy}>
            <Compass size={15} />
            {t.caseBannerBtn}
          </button>
        </div>
      </section>
    </main>
  );
}
