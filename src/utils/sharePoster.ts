import { formatInsight } from '../i18n/reportText';
import type {
  CityConfig,
  EmbeddabilityAnalysis,
  Locale,
  CognitiveReport,
  ReconstructionResult,
} from '../types';

export type PosterFormat = 'portrait-3x4' | 'landscape-16x9';

export interface SharePosterParams {
  format: PosterFormat;
  city: CityConfig;
  locale: Locale;
  reconstruction: ReconstructionResult;
  embeddability: EmbeddabilityAnalysis;
  report: CognitiveReport;
  /** High-res canvas of the 0% true geographic map */
  trueMapCanvas: HTMLCanvasElement | null;
  /** High-res canvas of the 100% warped mental map */
  mentalMapCanvas: HTMLCanvasElement | null;
  /** Optional custom tagline or site watermark override */
  siteWatermark?: string;
}

const COLORS = {
  paper: '#f7f3eb',
  plateBg: '#ede9df',
  insetBg: '#faf8f3',
  ink: '#181a1f',
  inkSecondary: '#464a52',
  inkMuted: '#787b82',
  rule: '#d8d0c2',
  ruleStrong: '#b8ae9c',
  accent: '#b5523b',
  sage: '#4e6e58',
  slate: '#476a80',
};

function resolveWatermark(override?: string): string {
  if (override) return override;
  if (typeof window !== 'undefined') {
    const host = window.location.host;
    // Only display clean domain names as watermark (never ugly raw IPs or localhost)
    if (
      host &&
      !host.startsWith('localhost') &&
      !host.startsWith('127.') &&
      !/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(host)
    ) {
      return `MindAtlas · ${host}`;
    }
  }
  return 'MindAtlas · 你以为的世界';
}

function formatDateStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

/**
 * Word/character wrapper that handles CJK, Japanese, and Latin text cleanly.
 */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  let current = '';

  const tokens = text.match(/[\u4e00-\u9fff\u3040-\u30ff\uff00-\uffef]|[A-Za-z0-9._%+-]+|\s+|./g) ?? [text];

  for (const tok of tokens) {
    const test = current + tok;
    if (ctx.measureText(test).width > maxWidth && current.trim().length > 0) {
      lines.push(current.trimEnd());
      current = tok.trimStart();
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current.trim().length > 0 && lines.length < maxLines) {
    lines.push(current.trimEnd());
  } else if (lines.length === maxLines && current.trim().length > 0) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 2 ? `${last.slice(0, -1)}…` : `${last}…`;
  }
  return lines;
}

/**
 * Draw source canvas into destination rectangle using center-cover (preserving aspect ratio, zero stretching).
 */
function drawCanvasCover(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const sw = src.width;
  const sh = src.height;
  if (sw <= 0 || sh <= 0) return;

  const srcAspect = sw / sh;
  const dstAspect = dw / dh;

  let sx = 0;
  let sy = 0;
  let cropW = sw;
  let cropH = sh;

  if (srcAspect > dstAspect) {
    cropW = sh * dstAspect;
    sx = (sw - cropW) / 2;
  } else {
    cropH = sw / dstAspect;
    sy = (sh - cropH) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(src, sx, sy, cropW, cropH, dx, dy, dw, dh);
  ctx.restore();
}

function drawCornerTicks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len = 12,
) {
  ctx.save();
  ctx.strokeStyle = COLORS.ruleStrong;
  ctx.lineWidth = 1.5;
  const corners: Array<[number, number, number, number]> = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * len);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * len, cy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlateTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  accentColor: string,
) {
  ctx.save();
  ctx.font = '600 13px "JetBrains Mono", "Inter", sans-serif';
  const tw = ctx.measureText(label).width;
  const padX = 12;
  const h = 28;
  const w = tw + padX * 2 + 12;

  ctx.fillStyle = 'rgba(250, 248, 243, 0.94)';
  ctx.strokeStyle = COLORS.ruleStrong;
  ctx.lineWidth = 1;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(x + 12, y + h / 2, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = COLORS.ink;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 22, y + h / 2 + 0.5);
  ctx.restore();
}

function getPosterCopy(city: CityConfig, locale: Locale, scalePct: number) {
  const cName = city.name[locale];
  const scaleTag =
    Math.abs(scalePct) < 8
      ? locale === 'en'
        ? 'Balanced'
        : locale === 'ja'
          ? 'ほぼ実寸'
          : '接近现实'
      : scalePct > 0
        ? locale === 'en'
          ? `+${scalePct}% expanded`
          : locale === 'ja'
            ? `+${scalePct}% 拡大`
            : `+${scalePct}% 放大`
        : locale === 'en'
          ? `${scalePct}% compressed`
          : locale === 'ja'
            ? `${scalePct}% 縮小`
            : `${scalePct}% 压缩`;

  if (locale === 'en') {
    return {
      eyebrow: 'COGNITIVE CARTOGRAPHY · EXPERIMENTAL PLATE',
      title: `The ${cName} I Imagine`,
      mentalTag: 'RECONSTRUCTED MENTAL MAP · 100% TPS',
      realTag: 'REAL GEOGRAPHY · 1:1 REF',
      kpiLabels: ['PERCEIVED SCALE', 'MEAN ABS ERROR', 'TRIANGLE CONFLICTS', 'MDS STRESS-1'],
      scaleTag,
      insightsTitle: 'KEY COGNITIVE FINDINGS',
      footerLeft: '© OpenStreetMap contributors (ODbL 1.0) · Metric MDS + TPS',
    };
  }
  if (locale === 'ja') {
    return {
      eyebrow: '認知地図実験レポート · COGNITIVE CARTOGRAPHY',
      title: `私の頭の中の${cName}`,
      mentalTag: '心理地図（TPS 空間変形 100%）',
      realTag: '実際の地理（1:1 参照）',
      kpiLabels: ['全体スケール', '平均絶対誤差', '三角不等式違反', 'MDS ストレス'],
      scaleTag,
      insightsTitle: '主な認知バイアス所見',
      footerLeft: '© OpenStreetMap contributors (ODbL 1.0) · Metric MDS + TPS',
    };
  }
  if (locale === 'zh-HK') {
    return {
      eyebrow: '認知地理實驗檔案 · COGNITIVE CARTOGRAPHY',
      title: `我以為的${cName}`,
      mentalTag: '重建心理地圖 · 100% TPS 形變',
      realTag: '真實地理 · 同比例參考',
      kpiLabels: ['整體尺度偏差', '平均絕對誤差', '三角不等式矛盾', 'MDS 擬合殘差'],
      scaleTag,
      insightsTitle: '核心空間認知發現',
      footerLeft: '© OpenStreetMap contributors (ODbL 1.0) · Metric MDS + TPS',
    };
  }
  return {
    eyebrow: '认知地理实验档案 · COGNITIVE CARTOGRAPHY',
    title: `我以为的${cName}`,
    mentalTag: '重建心理地图 · 100% TPS 形变',
    realTag: '真实地理 · 同比例参考',
    kpiLabels: ['整体尺度偏差', '平均绝对误差', '三角不等式矛盾', 'MDS 拟合残差'],
    scaleTag,
    insightsTitle: '核心空间认知发现',
    footerLeft: '© OpenStreetMap contributors (ODbL 1.0) · Metric MDS + TPS',
  };
}

/**
 * Render an editorial, archival-quality MindAtlas share poster (3:4 portrait for
 * Xiaohongshu / WeChat Moments, or 16:9 landscape for Bilibili / X / desktop).
 */
export function renderSharePoster(params: SharePosterParams): HTMLCanvasElement {
  const {
    format,
    city,
    locale,
    reconstruction,
    embeddability,
    report,
    trueMapCanvas,
    mentalMapCanvas,
    siteWatermark,
  } = params;

  const isPortrait = format === 'portrait-3x4';
  const W = isPortrait ? 1080 : 1600;
  const H = isPortrait ? 1440 : 900;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const copy = getPosterCopy(city, locale, report.overallScalePct);
  const watermark = resolveWatermark(siteWatermark);
  const formattedInsights = report.insights
    .slice(0, 3)
    .map((ins) => formatInsight(ins, city, locale));

  // 1. Warm archival paper background + subtle grain-free drafting frame
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, W, H);

  const margin = isPortrait ? 36 : 32;
  ctx.strokeStyle = COLORS.rule;
  ctx.lineWidth = 1.25;
  ctx.strokeRect(margin, margin, W - margin * 2, H - margin * 2);
  drawCornerTicks(ctx, margin, margin, W - margin * 2, H - margin * 2, 14);

  const pad = isPortrait ? 64 : 58;
  const contentW = W - pad * 2;

  if (isPortrait) {
    // ── PORTRAIT 3:4 EDITORIAL POSTER (1080 × 1440) ──

    // Masthead
    let y = 78;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    ctx.font = '700 22px "Cormorant Garamond", "Noto Serif SC", Georgia, serif';
    ctx.fillText('MindAtlas', pad, y);

    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText('  /  ' + copy.eyebrow, pad + 114, y - 1);

    ctx.textAlign = 'right';
    ctx.fillText(`SPECIMEN · ${city.id.toUpperCase()} · ${formatDateStamp()}`, W - pad, y - 1);

    y += 18;
    ctx.strokeStyle = COLORS.ruleStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(W - pad, y);
    ctx.stroke();

    // Main Serif Title + Lead Pull-Quote
    y += 66;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    ctx.font = '700 54px "Noto Serif SC", "Cormorant Garamond", Georgia, serif';
    ctx.fillText(copy.title, pad, y);

    // Subtle right-side scale stamp next to title
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.accent;
    ctx.font = '600 30px "JetBrains Mono", monospace';
    ctx.fillText(`${reconstruction.overallScaleFactor.toFixed(2)}×`, W - pad, y - 10);
    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = '500 13px "JetBrains Mono", "Inter", sans-serif';
    ctx.fillText(copy.scaleTag, W - pad, y + 12);

    y += 38;
    const subDeck =
      locale === 'en'
        ? `${city.subtitle.en} · ${reconstruction.connectivity.observedEdges} blind distance estimates`
        : locale === 'ja'
          ? `${city.subtitle.ja} · 盲測 ${reconstruction.connectivity.observedEdges} ペアから再構築`
          : `${city.subtitle[locale]} · 基于 ${reconstruction.connectivity.observedEdges} 组盲测距离重建`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.font = '400 19px "Noto Serif SC", "Inter", sans-serif';
    const quoteLines = wrapTextLines(ctx, subDeck, contentW, 2);
    for (const ln of quoteLines) {
      ctx.fillText(ln, pad, y);
      y += 28;
    }

    // Hero Cartographic Plate (Mental Map + Real Map Inset, near 4:3 ratio to preserve scale bar intact)
    const plateY = y + 10;
    const plateH = 696;
    ctx.fillStyle = COLORS.plateBg;
    ctx.fillRect(pad, plateY, contentW, plateH);

    const primaryMap = mentalMapCanvas ?? trueMapCanvas;
    if (primaryMap) {
      drawCanvasCover(ctx, primaryMap, pad, plateY, contentW, plateH);
    }

    // Inner plate border
    ctx.strokeStyle = COLORS.ruleStrong;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pad, plateY, contentW, plateH);

    // Mental map archival tag (top-left)
    drawPlateTag(ctx, pad + 16, plateY + 16, copy.mentalTag, COLORS.accent);

    // Real Map Mini Inset (bottom-right) for immediate 1:1 visual comparison!
    if (trueMapCanvas && mentalMapCanvas) {
      const insetW = 280;
      const insetH = 210;
      const insetX = pad + contentW - insetW - 18;
      const insetY = plateY + plateH - insetH - 18;

      ctx.save();
      ctx.shadowColor = 'rgba(24, 26, 31, 0.18)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = COLORS.insetBg;
      ctx.fillRect(insetX - 4, insetY - 4, insetW + 8, insetH + 8);
      ctx.restore();

      drawCanvasCover(ctx, trueMapCanvas, insetX, insetY, insetW, insetH);
      ctx.strokeStyle = COLORS.ruleStrong;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(insetX, insetY, insetW, insetH);

      // Compact inset title strip at top of inset
      ctx.fillStyle = 'rgba(250, 248, 243, 0.92)';
      ctx.fillRect(insetX + 1, insetY + 1, insetW - 2, 24);
      ctx.fillStyle = COLORS.slate;
      ctx.beginPath();
      ctx.arc(insetX + 11, insetY + 13, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.ink;
      ctx.font = '600 11px "JetBrains Mono", "Inter", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(copy.realTag, insetX + 20, insetY + 13.5);
    }

    // 4-Column Editorial KPI Strip
    const kpiY = plateY + plateH + 28;
    const kpiH = 92;
    ctx.strokeStyle = COLORS.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, kpiY);
    ctx.lineTo(W - pad, kpiY);
    ctx.moveTo(pad, kpiY + kpiH);
    ctx.lineTo(W - pad, kpiY + kpiH);
    ctx.stroke();

    const kpiItems = [
      {
        label: copy.kpiLabels[0],
        value: `${reconstruction.overallScaleFactor.toFixed(2)}×`,
        sub: copy.scaleTag,
        accent: true,
      },
      {
        label: copy.kpiLabels[1],
        value: `${reconstruction.meanAbsErrorKm.toFixed(2)} km`,
        sub: `${reconstruction.meanSignedErrorKm >= 0 ? '+' : ''}${reconstruction.meanSignedErrorKm.toFixed(1)} km`,
        accent: false,
      },
      {
        label: copy.kpiLabels[2],
        value: `${embeddability.violatedTriangles.length} / ${embeddability.observedTrianglesCount}`,
        sub: `${Math.round(embeddability.violationRate * 100)}% non-metric`,
        accent: embeddability.violatedTriangles.length > 0,
      },
      {
        label: copy.kpiLabels[3],
        value: reconstruction.stress1.toFixed(3),
        sub: `RMSE ${reconstruction.rmseFitKm.toFixed(2)} km`,
        accent: false,
      },
    ];

    const colW = contentW / 4;
    kpiItems.forEach((item, idx) => {
      const cx = pad + idx * colW;
      if (idx > 0) {
        ctx.strokeStyle = COLORS.rule;
        ctx.beginPath();
        ctx.moveTo(cx, kpiY + 14);
        ctx.lineTo(cx, kpiY + kpiH - 14);
        ctx.stroke();
      }
      const tx = cx + (idx === 0 ? 4 : 18);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = COLORS.inkMuted;
      ctx.font = '600 11px "JetBrains Mono", "Inter", sans-serif';
      ctx.fillText(item.label, tx, kpiY + 26);

      ctx.fillStyle = item.accent ? COLORS.accent : COLORS.ink;
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.fillText(item.value, tx, kpiY + 60);

      ctx.fillStyle = COLORS.inkMuted;
      ctx.font = '400 12px "JetBrains Mono", "Inter", sans-serif';
      ctx.fillText(item.sub, tx, kpiY + 80);
    });

    // Editorial Key Findings
    let insY = kpiY + kpiH + 34;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = '600 12px "JetBrains Mono", "Inter", sans-serif';
    ctx.fillText(copy.insightsTitle, pad, insY);
    insY += 28;

    const shownInsights = formattedInsights.slice(0, 3);
    shownInsights.forEach((ins, idx) => {
      if (insY > H - 115) return;
      ctx.fillStyle = COLORS.accent;
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillText(`0${idx + 1}`, pad, insY);

      ctx.fillStyle = COLORS.ink;
      ctx.font = '500 18px "Noto Serif SC", "Inter", sans-serif';
      const lines = wrapTextLines(ctx, ins.headline, contentW - 38, 2);
      for (const ln of lines) {
        ctx.fillText(ln, pad + 36, insY);
        insY += 25;
      }
      insY += 10;
    });

    // Footer Bar
    const footY = H - 62;
    ctx.strokeStyle = COLORS.rule;
    ctx.beginPath();
    ctx.moveTo(pad, footY - 24);
    ctx.lineTo(W - pad, footY - 24);
    ctx.stroke();

    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = '400 12px "JetBrains Mono", "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(copy.footerLeft, pad, footY);

    ctx.fillStyle = COLORS.ink;
    ctx.font = '600 14px "Noto Serif SC", "JetBrains Mono", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(watermark, W - pad, footY);
  } else {
    // ── LANDSCAPE 16:9 BILIBILI / DESKTOP COMPARISON PLATE (1600 × 900) ──
    let y = 76;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = '600 12px "JetBrains Mono", "Inter", sans-serif';
    ctx.fillText(`MINDATLAS  /  ${copy.eyebrow}`, pad, y);

    ctx.textAlign = 'right';
    ctx.fillText(`SPECIMEN · ${city.id.toUpperCase()} · ${formatDateStamp()}`, W - pad, y);

    y += 50;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.ink;
    ctx.font = '700 44px "Noto Serif SC", "Cormorant Garamond", Georgia, serif';
    ctx.fillText(copy.title, pad, y);

    // Inline KPI summary on top-right
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.accent;
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(
      `Scale ${reconstruction.overallScaleFactor.toFixed(2)}× (${copy.scaleTag})   ·   MAE ${reconstruction.meanAbsErrorKm.toFixed(2)} km   ·   Stress ${reconstruction.stress1.toFixed(3)}`,
      W - pad,
      y - 6,
    );

    const plateY = y + 26;
    const plateH = 548; // Matches 4:3 canvas aspect ratio (730x548) so scale bar & edges are never clipped
    const gap = 24;
    const halfW = (contentW - gap) / 2;

    // Left: True Map
    ctx.fillStyle = COLORS.plateBg;
    ctx.fillRect(pad, plateY, halfW, plateH);
    if (trueMapCanvas) {
      drawCanvasCover(ctx, trueMapCanvas, pad, plateY, halfW, plateH);
    }
    ctx.strokeStyle = COLORS.ruleStrong;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(pad, plateY, halfW, plateH);
    drawPlateTag(ctx, pad + 14, plateY + 14, copy.realTag, COLORS.slate);

    // Right: Mental Map
    const rightX = pad + halfW + gap;
    ctx.fillStyle = COLORS.plateBg;
    ctx.fillRect(rightX, plateY, halfW, plateH);
    if (mentalMapCanvas ?? trueMapCanvas) {
      drawCanvasCover(ctx, (mentalMapCanvas ?? trueMapCanvas)!, rightX, plateY, halfW, plateH);
    }
    ctx.strokeStyle = COLORS.ruleStrong;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(rightX, plateY, halfW, plateH);
    drawPlateTag(ctx, rightX + 14, plateY + 14, copy.mentalTag, COLORS.accent);

    // Lead insight strip below maps
    const noteY = plateY + plateH + 38;
    const headline = formattedInsights[0]?.headline ?? '';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.font = '500 18px "Noto Serif SC", "Inter", sans-serif';
    if (headline) {
      const lines = wrapTextLines(ctx, `“${headline}”`, contentW - 320, 1);
      ctx.fillText(lines[0] ?? '', pad, noteY);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.ink;
    ctx.font = '600 15px "Noto Serif SC", "JetBrains Mono", sans-serif';
    ctx.fillText(watermark, W - pad, noteY);

    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = '400 12px "JetBrains Mono", "Inter", sans-serif';
    ctx.fillText(copy.footerLeft, pad, H - 50);
  }

  return canvas;
}

/**
 * Render a single video frame for the morphing animation recorder (0% -> 100% -> 0% loop)
 * into an editorial archival frame suitable for Bilibili (16:9) or Xiaohongshu (3:4).
 */
export function drawMorphVideoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sourceCanvas: HTMLCanvasElement,
  city: CityConfig,
  locale: Locale,
  morphPct: number,
  scaleFactor: number,
) {
  const isPortrait = height > width;
  const pad = isPortrait ? 44 : 42;
  const contentW = width - pad * 2;
  const watermark = resolveWatermark();
  const cName = city.name[locale];

  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = COLORS.rule;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Header
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.inkMuted;
  ctx.font = `600 ${isPortrait ? 13 : 12}px "JetBrains Mono", "Inter", sans-serif`;
  ctx.fillText('MINDATLAS · REALITY TO MENTAL MAP', pad, 62);

  ctx.textAlign = 'right';
  ctx.fillText(`1:1 KM LOCKED · SCALE ${scaleFactor.toFixed(2)}×`, width - pad, 62);

  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 ${isPortrait ? 42 : 34}px "Noto Serif SC", "Cormorant Garamond", Georgia, serif`;
  const titleText =
    locale === 'en'
      ? `The ${cName} I Imagine`
      : locale === 'ja'
        ? `私の頭の中の${cName}`
        : `我以为的${cName}`;
  ctx.fillText(titleText, pad, isPortrait ? 114 : 104);

  // Live morph percentage readout on top-right
  ctx.textAlign = 'right';
  ctx.fillStyle = morphPct > 5 ? COLORS.accent : COLORS.slate;
  ctx.font = `600 ${isPortrait ? 34 : 28}px "JetBrains Mono", monospace`;
  ctx.fillText(`${Math.round(morphPct)}%`, width - pad, isPortrait ? 114 : 104);

  // Map plate
  const plateY = isPortrait ? 138 : 124;
  const plateH = height - plateY - (isPortrait ? 130 : 102);
  ctx.fillStyle = COLORS.plateBg;
  ctx.fillRect(pad, plateY, contentW, plateH);
  drawCanvasCover(ctx, sourceCanvas, pad, plateY, contentW, plateH);
  ctx.strokeStyle = COLORS.ruleStrong;
  ctx.lineWidth = 1.3;
  ctx.strokeRect(pad, plateY, contentW, plateH);

  // Animated progress rail below plate
  const barY = plateY + plateH + 34;
  ctx.fillStyle = COLORS.rule;
  ctx.fillRect(pad, barY, contentW, 4);
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(pad, barY, (contentW * Math.max(0, Math.min(100, morphPct))) / 100, 4);

  // Progress thumb dot
  const thumbX = pad + (contentW * Math.max(0, Math.min(100, morphPct))) / 100;
  ctx.beginPath();
  ctx.arc(thumbX, barY + 2, 7, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.accent;
  ctx.fill();
  ctx.strokeStyle = COLORS.paper;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Labels beneath rail
  const labelY = barY + 28;
  ctx.font = '500 13px "JetBrains Mono", "Inter", sans-serif';
  ctx.fillStyle = COLORS.inkMuted;
  ctx.textAlign = 'left';
  ctx.fillText(locale === 'en' ? '0% Real Geography' : '0% 真实地理', pad, labelY);

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(watermark, width / 2, labelY);

  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.inkMuted;
  ctx.fillText(locale === 'en' ? '100% Mental Map' : '100% 心理地图', width - pad, labelY);
}

/**
 * Render a 3:4 archival collective cognitive map poster from the Group Research page.
 */
export function renderGroupPoster(params: {
  city: CityConfig;
  locale: Locale;
  cohortLabel: string;
  sessionCount: number;
  edgeCount: number;
  scaleFactor: number | null;
  stress1: number | null;
  mapCanvas: HTMLCanvasElement;
}): HTMLCanvasElement {
  const { city, locale, cohortLabel, sessionCount, edgeCount, scaleFactor, stress1, mapCanvas } = params;
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const pad = 64;
  const contentW = W - pad * 2;
  const watermark = resolveWatermark();
  const cName = city.name[locale];

  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = COLORS.rule;
  ctx.lineWidth = 1.25;
  ctx.strokeRect(36, 36, W - 72, H - 72);
  drawCornerTicks(ctx, 36, 36, W - 72, H - 72, 14);

  let y = 78;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.ink;
  ctx.font = '700 22px "Cormorant Garamond", "Noto Serif SC", Georgia, serif';
  ctx.fillText('MindAtlas', pad, y);
  ctx.fillStyle = COLORS.inkMuted;
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillText('  /  COLLECTIVE COGNITIVE CARTOGRAPHY', pad + 114, y - 1);
  ctx.textAlign = 'right';
  ctx.fillText(`N = ${sessionCount} · ${formatDateStamp()}`, W - pad, y - 1);

  y += 18;
  ctx.strokeStyle = COLORS.ruleStrong;
  ctx.beginPath();
  ctx.moveTo(pad, y);
  ctx.lineTo(W - pad, y);
  ctx.stroke();

  y += 68;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.ink;
  ctx.font = '700 52px "Noto Serif SC", "Cormorant Garamond", Georgia, serif';
  const title =
    locale === 'en'
      ? `Collective Mental Map: ${cName}`
      : locale === 'ja'
        ? `みんなの頭の中の${cName}`
        : sessionCount <= 1
          ? `我以为的${cName}`
          : `大家眼中的${cName}`;
  ctx.fillText(title, pad, y);

  y += 38;
  ctx.fillStyle = COLORS.inkSecondary;
  ctx.font = '400 20px "Noto Serif SC", "Inter", sans-serif';
  const subtitle =
    locale === 'en'
      ? `${cohortLabel} · ${sessionCount} participant${sessionCount === 1 ? '' : 's'} · ${edgeCount} blind distance estimates`
      : `${cohortLabel} · 汇聚 ${sessionCount} 份匿名样本 · ${edgeCount} 组盲测直线距离重建`;
  ctx.fillText(subtitle, pad, y);

  const plateY = y + 26;
  const plateH = 880;
  ctx.fillStyle = COLORS.plateBg;
  ctx.fillRect(pad, plateY, contentW, plateH);
  drawCanvasCover(ctx, mapCanvas, pad, plateY, contentW, plateH);
  ctx.strokeStyle = COLORS.ruleStrong;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(pad, plateY, contentW, plateH);

  const tag =
    locale === 'en'
      ? `COLLECTIVE TPS MENTAL MAP · N=${sessionCount}`
      : `心理地图重建 · N=${sessionCount}`;
  drawPlateTag(ctx, pad + 16, plateY + 16, tag, COLORS.accent);

  // Metric footer band
  const kpiY = plateY + plateH + 34;
  ctx.strokeStyle = COLORS.rule;
  ctx.beginPath();
  ctx.moveTo(pad, kpiY);
  ctx.lineTo(W - pad, kpiY);
  ctx.stroke();

  const scaleTxt = scaleFactor !== null ? `${scaleFactor.toFixed(2)}×` : '—';
  const stressTxt = stress1 !== null ? stress1.toFixed(3) : '—';
  const cols = [
    { k: locale === 'en' ? 'PERCEIVED SCALE' : '整体尺度偏差', v: scaleTxt, accent: true },
    { k: locale === 'en' ? 'MDS STRESS-1' : 'MDS 拟合残差', v: stressTxt, accent: false },
    { k: locale === 'en' ? 'OBSERVED EDGES' : '有效距离样本', v: `${edgeCount}`, accent: false },
  ];
  const cw = contentW / 3;
  cols.forEach((c, i) => {
    const cx = pad + i * cw + (i === 0 ? 4 : 18);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.inkMuted;
    ctx.font = '600 12px "JetBrains Mono", "Inter", sans-serif';
    ctx.fillText(c.k, cx, kpiY + 34);
    ctx.fillStyle = c.accent ? COLORS.accent : COLORS.ink;
    ctx.font = '600 32px "JetBrains Mono", monospace';
    ctx.fillText(c.v, cx, kpiY + 76);
  });

  const footY = H - 62;
  ctx.strokeStyle = COLORS.rule;
  ctx.beginPath();
  ctx.moveTo(pad, footY - 24);
  ctx.lineTo(W - pad, footY - 24);
  ctx.stroke();

  ctx.fillStyle = COLORS.inkMuted;
  ctx.font = '400 12px "JetBrains Mono", "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('© OpenStreetMap contributors (ODbL 1.0) · Weighted Metric MDS + TPS', pad, footY);

  ctx.fillStyle = COLORS.ink;
  ctx.font = '600 14px "Noto Serif SC", "JetBrains Mono", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(watermark, W - pad, footY);

  return canvas;
}
