import type { Translations } from '../i18n/translations';
import type { Locale } from '../types';

export type AppView = 'landing' | 'quiz' | 'results' | 'group';

interface HeaderProps {
  view: AppView;
  locale: Locale;
  t: Translations;
  onNavigate: (view: AppView) => void;
  onRunCaseStudy: () => void;
  onChangeLocale: (locale: Locale) => void;
}

export function Header({
  view,
  locale,
  t,
  onNavigate,
  onRunCaseStudy,
  onChangeLocale,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <button
          type="button"
          className="brand-mark"
          onClick={() => onNavigate('landing')}
        >
          <span className="brand-title">MindAtlas</span>
          <span className="brand-sub">你以为的世界</span>
        </button>

        <nav className="header-actions" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-link ${view === 'landing' || view === 'quiz' || view === 'results' ? 'active' : ''}`}
            onClick={() => onNavigate('landing')}
          >
            {t.navExperiment}
          </button>
          <button
            type="button"
            className={`nav-link ${view === 'group' ? 'active' : ''}`}
            onClick={() => onNavigate('group')}
          >
            {t.navGroup}
          </button>
          <button
            type="button"
            className="nav-link"
            onClick={onRunCaseStudy}
          >
            {t.navCaseStudy}
          </button>

          <select
            aria-label="Language"
            className="locale-select"
            value={locale}
            onChange={(e) => onChangeLocale(e.target.value as Locale)}
          >
            <option value="zh-CN">简体中文</option>
            <option value="zh-HK">繁體中文</option>
            <option value="en">English</option>
            <option value="ja">日本語</option>
          </select>
        </nav>
      </div>
    </header>
  );
}
