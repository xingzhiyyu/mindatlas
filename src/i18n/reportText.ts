import type { CityConfig, Locale, ReportInsight } from '../types';

export function formatInsight(
  insight: ReportInsight,
  city: CityConfig,
  locale: Locale,
): { headline: string; detail: string } {
  const cityName = city.name[locale];
  const barrierName = city.barrier.name[locale];
  const p = insight.params;

  if (insight.kind === 'insufficient') {
    const isOverall = insight.id === 'insufficient-overall';
    if (locale === 'zh-CN') {
      return isOverall
        ? {
            headline: `当前仅观测到 ${p.observedEdges} 条距离边（覆盖 ${p.observedLandmarks}/${p.totalLandmarks} 个地标），暂不足以得出确定性空间结论。`,
            detail: '建议继续补充题目，建立连通且具备三角约束的观测图后再解读整体认知偏差。',
          }
        : {
            headline: `当前观测覆盖 ${p.observedLandmarks}/${p.totalLandmarks} 个地标（${p.observedEdges} 条边），局部区域仍存在较高不确定性。`,
            detail: '以下结论仅基于已观测的地标对；继续回答更多问题将显著收紧未约束区域的误差范围。',
          };
    }
    if (locale === 'zh-HK') {
      return isOverall
        ? {
            headline: `目前僅觀測到 ${p.observedEdges} 條距離邊（覆蓋 ${p.observedLandmarks}/${p.totalLandmarks} 個地標），尚不足以得出確定性空間結論。`,
            detail: '建議繼續補充題目，建立連通且具備三角約束的觀測圖後再解讀整體認知偏差。',
          }
        : {
            headline: `目前觀測覆蓋 ${p.observedLandmarks}/${p.totalLandmarks} 個地標（${p.observedEdges} 條邊），局部區域仍存在較高不確定性。`,
            detail: '以下結論僅基於已觀測的地標對；繼續回答更多問題將顯著收緊未約束區域的誤差範圍。',
          };
    }
    if (locale === 'ja') {
      return isOverall
        ? {
            headline: `現在の観測は ${p.observedEdges} ペア（${p.observedLandmarks}/${p.totalLandmarks} 地点）にとどまり、確定的な結論を出すにはデータが不足しています。`,
            detail: 'さらに距離を入力し、十分な三角拘束を備えたグラフにしてから傾向を解釈することをおすすめします。',
          }
        : {
            headline: `観測カバー率は ${p.observedLandmarks}/${p.totalLandmarks} 地点（${p.observedEdges} ペア）で、一部領域に不確実性が残っています。`,
            detail: '以下の所見は観測済みペアに基づく暫定結果です。回答を追加すると再現精度が向上します。',
          };
    }
    return isOverall
      ? {
          headline: `Only ${p.observedEdges} distance pairs observed (${p.observedLandmarks}/${p.totalLandmarks} landmarks)—insufficient data for confident generalizations.`,
          detail: 'Answer more pairs to form a connected, triangulated graph before drawing broad conclusions.',
        }
      : {
          headline: `Coverage spans ${p.observedLandmarks}/${p.totalLandmarks} landmarks (${p.observedEdges} pairs); under-constrained regions remain uncertain.`,
          detail: 'Findings below reflect observed pairs only. Continuing the test will tighten local bounds.',
        };
  }

  if (insight.kind === 'scale') {
    const dir = String(p.direction);
    const pct = Number(p.pct);
    const factor = p.scaleFactor;
    if (locale === 'zh-CN') {
      if (dir === 'expanded') {
        return {
          headline: `你心目中的${cityName}比现实大了约 ${pct}%（中位尺度比 ${factor}×）。`,
          detail: '由于刚性 Procrustes 对齐禁止缩放，这种整体扩张感在心理地图上被原样保留。',
        };
      }
      if (dir === 'compressed') {
        return {
          headline: `你心目中的${cityName}比现实紧凑了约 ${pct}%（中位尺度比 ${factor}×）。`,
          detail: '你倾向于低估地标间的直线距离，使心理地图整体向内收缩。',
        };
      }
      return {
        headline: `你对${cityName}整体尺度的直觉非常接近现实（中位尺度比 ${factor}×）。`,
        detail: '整体放大或压缩偏差控制在 ±8% 以内，误差更多表现为局部拉伸或方向扭曲。',
      };
    }
    if (locale === 'zh-HK') {
      if (dir === 'expanded') {
        return {
          headline: `你心目中的${cityName}比現實大了約 ${pct}%（中位尺度比 ${factor}×）。`,
          detail: '由於剛性 Procrustes 對齊禁止縮放，這種整體擴張感在心理地圖上被原樣保留。',
        };
      }
      if (dir === 'compressed') {
        return {
          headline: `你心目中的${cityName}比現實緊湊了約 ${pct}%（中位尺度比 ${factor}×）。`,
          detail: '你傾向於低估地標間的直線距離，使心理地圖整體向內收縮。',
        };
      }
      return {
        headline: `你對${cityName}整體尺度的直覺非常接近現實（中位尺度比 ${factor}×）。`,
        detail: '整體放大或壓縮偏差控制在 ±8% 以內，誤差更多表現為局部拉伸或方向扭曲。',
      };
    }
    if (locale === 'ja') {
      if (dir === 'expanded') {
        return {
          headline: `あなたの頭の中の${cityName}は現実より約 ${pct}% 大きく広がっています（中央値スケール比 ${factor}×）。`,
          detail: 'スケーリングなしの剛体 Procrustes 整列により、この全体膨張バイアスがそのまま地図に表れています。',
        };
      }
      if (dir === 'compressed') {
        return {
          headline: `あなたの頭の中の${cityName}は現実より約 ${pct}% コンパクトに圧縮されています（中央値スケール比 ${factor}×）。`,
          detail: '地点間の直線距離を控えめに見積もる傾向があり、都市全体が小さく知覚されています。',
        };
      }
      return {
        headline: `${cityName}の全体スケール感は現実とよく一致しています（中央値スケール比 ${factor}×）。`,
        detail: '全体バイアスは ±8% 以内で、歪みは主に局所的な伸縮として現れています。',
      };
    }
    if (dir === 'expanded') {
      return {
        headline: `Your mental ${cityName} is roughly ${pct}% larger than reality (median scale ${factor}×).`,
        detail: 'Because rigid Procrustes alignment forbids rescaling, this city-wide expansion is preserved directly on the map.',
      };
    }
    if (dir === 'compressed') {
      return {
        headline: `Your mental ${cityName} is roughly ${pct}% more compact than reality (median scale ${factor}×).`,
        detail: 'You tend to underestimate straight-line spans, pulling landmarks closer together than their physical coordinates.',
      };
    }
    return {
      headline: `Your overall sense of ${cityName}'s scale is closely calibrated to reality (${factor}×).`,
      detail: 'Global scale bias sits within ±8%; remaining distortions are primarily local stretches or angular shifts.',
    };
  }

  if (insight.kind === 'barrier') {
    const wider = p.direction === 'wider';
    const pct = Number(p.pct);
    const n = Number(p.pairCount);
    if (locale === 'zh-CN') {
      return {
        headline: wider
          ? `你心目中的${barrierName}比现实宽了约 ${pct}%。`
          : `你心目中的${barrierName}比现实窄了约 ${pct}%。`,
        detail: `基于 ${n} 组跨越${barrierName}的地标对计算：物理阻隔或跨区换乘往往会放大主观心理距离。`,
      };
    }
    if (locale === 'zh-HK') {
      return {
        headline: wider
          ? `你心目中的${barrierName}比現實寬了約 ${pct}%。`
          : `你心目中的${barrierName}比現實窄了約 ${pct}%。`,
        detail: `基於 ${n} 組跨越${barrierName}的地標對計算：物理阻隔或跨區交通往往會改變主觀心理距離。`,
      };
    }
    if (locale === 'ja') {
      return {
        headline: wider
          ? `あなたの記憶では${barrierName}が現実より約 ${pct}% 広く感じられています。`
          : `あなたの記憶では${barrierName}が現実より約 ${pct}% 狭く感じられています。`,
        detail: `${barrierName}を跨ぐ ${n} ペアの観測から算出：水域や境界を跨ぐ移動は心理距離を大きく歪めることがあります。`,
      };
    }
    return {
      headline: wider
        ? `You imagine ${barrierName} to be about ${pct}% wider than it really is.`
        : `You imagine ${barrierName} to be about ${pct}% narrower than it really is.`,
      detail: `Computed across ${n} pairs crossing ${barrierName}; geographic barriers frequently stretch subjective distance.`,
    };
  }

  if (insight.kind === 'center-periphery') {
    const pat = String(p.pattern);
    const corePct = Number(p.corePct);
    const periphPct = Number(p.periphPct);
    const fmt = (v: number) => `${v >= 0 ? '+' : ''}${v}%`;

    if (locale === 'zh-CN') {
      if (pat === 'core-over-periph-accurate') {
        return {
          headline: `你对城市中心的距离普遍高估（${fmt(corePct)}），但对郊区距离的估计更加准确（${fmt(periphPct)}）。`,
          detail: `中心区高密度的地标与换乘节点常让人觉得市中心「比实际更宽广」（中心 ${p.coreCount} 对 / 外围 ${p.periphCount} 对）。`,
        };
      }
      if (pat === 'periph-compressed-core-accurate') {
        return {
          headline: `你对城市中心的尺度把握准确（${fmt(corePct)}），但显著压缩了外围郊区的跨度（${fmt(periphPct)}）。`,
          detail: `熟悉的核心区尺度清晰，而远郊在记忆中被拉近了（中心 ${p.coreCount} 对 / 外围 ${p.periphCount} 对）。`,
        };
      }
      if (pat === 'core-expanded-relative') {
        return {
          headline: `相比外围区域（${fmt(periphPct)}），你在记忆中把城市中心放大得更明显（${fmt(corePct)}）。`,
          detail: `中心与外围呈现明显的尺度梯度（中心 ${p.coreCount} 对 / 外围 ${p.periphCount} 对）。`,
        };
      }
      if (pat === 'periph-expanded-relative') {
        return {
          headline: `相比城市中心（${fmt(corePct)}），你对外围郊区距离的高估幅度更大（${fmt(periphPct)}）。`,
          detail: `外围跨度在心理地图中被显著拉长（中心 ${p.coreCount} 对 / 外围 ${p.periphCount} 对）。`,
        };
      }
      return {
        headline: `你对城市中心（${fmt(corePct)}）与外围郊区（${fmt(periphPct)}）的距离偏差较为一致。`,
        detail: `核心区与外围区域之间未出现强烈的尺度断层（中心 ${p.coreCount} 对 / 外围 ${p.periphCount} 对）。`,
      };
    }

    if (locale === 'zh-HK') {
      if (pat === 'core-over-periph-accurate') {
        return {
          headline: `你對城市中心的距離普遍高估（${fmt(corePct)}），但對郊區距離的估計更為準確（${fmt(periphPct)}）。`,
          detail: `市中心高密度的地標與轉乘節點常讓人覺得核心區「比實際更寬廣」（中心 ${p.coreCount} 對 / 外圍 ${p.periphCount} 對）。`,
        };
      }
      if (pat === 'periph-compressed-core-accurate') {
        return {
          headline: `你對城市中心的尺度把握準確（${fmt(corePct)}），但顯著壓縮了外圍郊區的跨度（${fmt(periphPct)}）。`,
          detail: `熟悉的核心區尺度清晰，而遠郊在記憶中被拉近了（中心 ${p.coreCount} 對 / 外圍 ${p.periphCount} 對）。`,
        };
      }
      return {
        headline: `市中心平均偏差為 ${fmt(corePct)}，外圍區域平均偏差為 ${fmt(periphPct)}。`,
        detail: `基於市中心 ${p.coreCount} 組與外圍 ${p.periphCount} 組已觀測地標對比較。`,
      };
    }

    if (locale === 'ja') {
      if (pat === 'core-over-periph-accurate') {
        return {
          headline: `都心部の距離は過大評価する傾向がある一方（${fmt(corePct)}）、郊外の距離感はより正確です（${fmt(periphPct)}）。`,
          detail: `都心 ${p.coreCount} ペアと郊外 ${p.periphCount} ペアの比較から算出されました。`,
        };
      }
      return {
        headline: `都心部の平均距離バイアスは ${fmt(corePct)}、郊外は ${fmt(periphPct)} でした。`,
        detail: `都心 ${p.coreCount} ペアと郊外 ${p.periphCount} ペアの観測データに基づきます。`,
      };
    }

    if (pat === 'core-over-periph-accurate') {
      return {
        headline: `You systematically overestimate distances in the urban core (${fmt(corePct)}), while your periphery estimates are more accurate (${fmt(periphPct)}).`,
        detail: `Dense central landmarks often inflate perceived scale compared with outer spans (${p.coreCount} core vs. ${p.periphCount} outer pairs).`,
      };
    }
    if (pat === 'periph-compressed-core-accurate') {
      return {
        headline: `Your downtown scale is well-calibrated (${fmt(corePct)}), but outer-district distances are notably compressed (${fmt(periphPct)}).`,
        detail: `Based on ${p.coreCount} core pairs and ${p.periphCount} outer pairs.`,
      };
    }
    return {
      headline: `Core distances average ${fmt(corePct)} vs. reality, while outer-district spans average ${fmt(periphPct)}.`,
      detail: `Compared across ${p.coreCount} core pairs and ${p.periphCount} outer pairs.`,
    };
  }

  if (insight.kind === 'consistency') {
    if (locale === 'zh-CN') {
      return {
        headline: `在 ${p.totalTriangles} 个完整观测三角形中，有 ${p.violatedCount} 个违背了三角不等式（最大缺口 ${p.worstExcessKm} km）。`,
        detail: `这表明你的心理距离并不构成严格的欧氏度量空间；二维 MDS 拟合 Stress-1 = ${p.stress1}，残差已如实呈现。`,
      };
    }
    if (locale === 'zh-HK') {
      return {
        headline: `在 ${p.totalTriangles} 個完整觀測三角形中，有 ${p.violatedCount} 個違背了三角不等式（最大缺口 ${p.worstExcessKm} km）。`,
        detail: `這表明你的心理距離並不構成嚴格的歐氏度量空間；二維 MDS 擬合 Stress-1 = ${p.stress1}。`,
      };
    }
    if (locale === 'ja') {
      return {
        headline: `完全観測された ${p.totalTriangles} 個の三角形のうち ${p.violatedCount} 個で三角不等式違反が見つかりました（最大乖離 ${p.worstExcessKm} km）。`,
        detail: `主観距離は厳密なユークリッド距離空間ではなく、2次元 MDS の Stress-1 = ${p.stress1} として残差が表れています。`,
      };
    }
    return {
      headline: `${p.violatedCount} of ${p.totalTriangles} fully observed triangles violate the triangle inequality (max gap ${p.worstExcessKm} km).`,
      detail: `Your mental distances do not form a strict Euclidean metric space; 2D MDS reports Stress-1 = ${p.stress1} without altering your answers.`,
    };
  }

  // distortion / Jacobian folding
  if (locale === 'zh-CN') {
    return {
      headline: `原始 TPS 形变在约 ${p.foldedPct}% 的区域出现局部地图折叠（最小 Jacobian 行列式 ${p.minDet}）。`,
      detail: '这意味着部分地标在心理空间中的相对方位发生了翻转或自交，建议结合正则平滑版与原始版对照查看。',
    };
  }
  if (locale === 'zh-HK') {
    return {
      headline: `原始 TPS 形變在約 ${p.foldedPct}% 的區域出現局部地圖折疊（最小 Jacobian 行列式 ${p.minDet}）。`,
      detail: '這意味著部分地標在心理空間中的相對方位發生了翻轉或自交，建議對照原始版與正則平滑版檢視。',
    };
  }
  if (locale === 'ja') {
    return {
      headline: `生の TPS 変形では領域の約 ${p.foldedPct}% に局所的な地図の折り返しが生じました（最小ヤコビアン ${p.minDet}）。`,
      detail: '一部ランドマークの相対配置が反転・自己交差しています。正則化スムージング版と比較して確認できます。',
    };
  }
  return {
    headline: `Raw TPS warping produces local map folding across ~${p.foldedPct}% of the canvas (min Jacobian det = ${p.minDet}).`,
    detail: 'Relative orientation inverts in those pockets; inspect both the raw warp and the regularized smooth variant.',
  };
}
