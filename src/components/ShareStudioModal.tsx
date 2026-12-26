import { Download, Film, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  CityConfig,
  EmbeddabilityAnalysis,
  Locale,
  CognitiveReport,
  ReconstructionResult,
} from '../types';
import { type PosterFormat, renderSharePoster } from '../utils/sharePoster';

interface ShareStudioModalProps {
  open: boolean;
  onClose: () => void;
  city: CityConfig;
  locale: Locale;
  reconstruction: ReconstructionResult;
  embeddability: EmbeddabilityAnalysis;
  report: CognitiveReport;
  getTrueMapCanvas: () => HTMLCanvasElement | null;
  getMentalMapCanvas: () => HTMLCanvasElement | null;
  onRecordVideo: (format: PosterFormat) => void;
  isRecordingVideo: boolean;
  recordProgressPct: number;
  videoSupported: boolean;
}

export function ShareStudioModal({
  open,
  onClose,
  city,
  locale,
  reconstruction,
  embeddability,
  report,
  getTrueMapCanvas,
  getMentalMapCanvas,
  onRecordVideo,
  isRecordingVideo,
  recordProgressPct,
  videoSupported,
}: ShareStudioModalProps) {
  const [format, setFormat] = useState<PosterFormat>('portrait-3x4');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const posterCanvas = renderSharePoster({
      format,
      city,
      locale,
      reconstruction,
      embeddability,
      report,
      trueMapCanvas: getTrueMapCanvas(),
      mentalMapCanvas: getMentalMapCanvas(),
    });
    const url = posterCanvas.toDataURL('image/png');
    setPreviewUrl(url);
  }, [open, format, city, locale, reconstruction, embeddability, report, getTrueMapCanvas, getMentalMapCanvas]);

  if (!open) return null;

  const isEn = locale === 'en';
  const isJa = locale === 'ja';
  const isHk = locale === 'zh-HK';

  const labels = {
    eyebrow: isEn
      ? 'SHARE STUDIO · ARCHIVAL POSTER & MORPH VIDEO'
      : isJa
        ? 'シェアスタジオ · ポスター＆変形動画'
        : isHk
          ? '分享工坊 · 實驗海報與形變動畫'
          : '分享工坊 · 实验海报与形变动画',
    title: isEn
      ? 'Export Poster & Animation'
      : isJa
        ? 'シェア用ポスター・動画の書き出し'
        : isHk
          ? '匯出社群海報與形變動畫'
          : '导出实验海报与形变动画',
    portrait: isEn ? '3:4 Vertical Poster' : isJa ? '3:4 縦長ポスター' : '3:4 竖版海报（小红书/朋友圈）',
    landscape: isEn ? '16:9 Side-by-Side' : isJa ? '16:9 横長比較' : '16:9 横版双图（B站/封面）',
    downloadPng: isEn ? 'Download High-Res PNG' : isJa ? '高解像度 PNG を保存' : '保存高清 PNG 海报',
    recordVideo: isEn
      ? 'Record 6s Morph Video'
      : isJa
        ? '6秒変形アニメーションを録画'
        : '一键录制 6 秒形变动画',
    recording: isEn
      ? `Recording morph loop ${recordProgressPct}%…`
      : isJa
        ? `変形アニメーション録画中 ${recordProgressPct}%…`
        : `正在录制形变动画 ${recordProgressPct}%…`,
    tip: isEn
      ? 'Poster uses your current zoom & map theme (Cartographic / Minimal, Metro, Warp Grid). Adjust the map first to frame your favorite view.'
      : isJa
        ? '現在の表示倍率・地図テーマ（地物着色／線画・地下鉄・グリッド）がそのまま書き出されます。'
        : '海报与动画会直接采用你当前的缩放视角、地物着色、彩色地铁和形变网格，先调好构图再导出效果最佳。',
  };

  const handleDownloadPoster = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `mindatlas-${city.id}-${format === 'portrait-3x4' ? 'poster-3x4' : 'compare-16x9'}.png`;
    a.click();
  };

  return (
    <div
      className="share-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={labels.title}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRecordingVideo) onClose();
      }}
    >
      <div className="share-modal-panel">
        <div className="share-modal-header">
          <div>
            <div className="eyebrow">{labels.eyebrow}</div>
            <h2 className="serif" style={{ fontSize: 24, margin: '4px 0 0' }}>
              {labels.title}
            </h2>
          </div>
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            disabled={isRecordingVideo}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="share-modal-controls">
          <div className="toolbar-group">
            <button
              type="button"
              className={`toggle-pill ${format === 'portrait-3x4' ? 'active' : ''}`}
              onClick={() => setFormat('portrait-3x4')}
              disabled={isRecordingVideo}
            >
              <ImageIcon size={13} />
              {labels.portrait}
            </button>
            <button
              type="button"
              className={`toggle-pill ${format === 'landscape-16x9' ? 'active' : ''}`}
              onClick={() => setFormat('landscape-16x9')}
              disabled={isRecordingVideo}
            >
              <ImageIcon size={13} />
              {labels.landscape}
            </button>
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              className="btn-primary"
              onClick={handleDownloadPoster}
              disabled={!previewUrl || isRecordingVideo}
            >
              <Download size={14} />
              {labels.downloadPng}
            </button>
            {videoSupported && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onRecordVideo(format)}
                disabled={isRecordingVideo}
              >
                {isRecordingVideo ? <Loader2 size={14} className="spin" /> : <Film size={14} />}
                {isRecordingVideo ? labels.recording : labels.recordVideo}
              </button>
            )}
          </div>
        </div>

        <div className="share-modal-preview">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`MindAtlas ${city.name[locale]} Share Poster`}
              className={`share-poster-img ${format}`}
            />
          ) : (
            <div className="mono" style={{ color: 'var(--ink-muted)', padding: 48 }}>
              Rendering archival poster…
            </div>
          )}
        </div>

        <p className="share-modal-tip">{labels.tip}</p>
      </div>
    </div>
  );
}
