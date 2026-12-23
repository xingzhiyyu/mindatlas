import { Matrix, SingularValueDecomposition } from 'ml-matrix';
import type { Point2D, ProcrustesResult } from '../../types';

/**
 * Rigid Orthogonal Procrustes alignment (O(2), NO SCALING).
 *
 * Aligns `source` (mental coordinates) to `target` (real projected coordinates)
 * by finding optimal translation t and orthogonal matrix R (R^T R = I, det(R) = +/-1)
 * minimizing sum_i w_i || R (source_i - mean_source) + mean_target - target_i ||^2.
 *
 * Allowing reflection (det(R) = -1) removes the mirror ambiguity inherent to MDS
 * (since pairwise distances are invariant to mirror flips).
 *
 * Scaling is strictly forbidden (s = 1) so the user's overall city-size perception
 * bias is preserved intact. An isotropic scale diagnostic is computed separately
 * for reporting purposes only.
 */
export function alignProcrustesRigid(
  source: Point2D[],
  target: Point2D[],
  weights?: number[],
): ProcrustesResult {
  const n = source.length;
  if (n !== target.length || n === 0) {
    return {
      aligned: source.map((p) => ({ ...p })),
      rotationMatrix: [
        [1, 0],
        [0, 1],
      ],
      translation: { x: 0, y: 0 },
      wasReflected: false,
      diagnosticScaleRatio: 1,
      rmsdKm: 0,
    };
  }

  const w = weights && weights.length === n ? weights : Array(n).fill(1);
  let wSum = 0;
  for (let i = 0; i < n; i++) wSum += w[i];
  if (wSum <= 0) wSum = 1;

  // Weighted centroids
  let sx = 0;
  let sy = 0;
  let tx = 0;
  let ty = 0;
  for (let i = 0; i < n; i++) {
    sx += w[i] * source[i].x;
    sy += w[i] * source[i].y;
    tx += w[i] * target[i].x;
    ty += w[i] * target[i].y;
  }
  sx /= wSum;
  sy /= wSum;
  tx /= wSum;
  ty /= wSum;

  // Cross-covariance H = X_c^T W Y_c (2x2)
  let h00 = 0;
  let h01 = 0;
  let h10 = 0;
  let h11 = 0;
  let normSourceSq = 0;
  let normTargetSq = 0;

  for (let i = 0; i < n; i++) {
    const x0 = source[i].x - sx;
    const x1 = source[i].y - sy;
    const y0 = target[i].x - tx;
    const y1 = target[i].y - ty;
    const wi = w[i];

    h00 += wi * x0 * y0;
    h01 += wi * x0 * y1;
    h10 += wi * x1 * y0;
    h11 += wi * x1 * y1;

    normSourceSq += wi * (x0 * x0 + x1 * x1);
    normTargetSq += wi * (y0 * y0 + y1 * y1);
  }

  const H = new Matrix([
    [h00, h01],
    [h10, h11],
  ]);

  const svd = new SingularValueDecomposition(H);
  const U = svd.leftSingularVectors;
  const V = svd.rightSingularVectors;

  // R = V * U^T maps centered source row/column vectors: p' = R * (p - s_mean) + t_mean
  const R = V.mmul(U.transpose());
  const r00 = R.get(0, 0);
  const r01 = R.get(0, 1);
  const r10 = R.get(1, 0);
  const r11 = R.get(1, 1);
  const detR = r00 * r11 - r01 * r10;
  const wasReflected = detR < 0;

  const aligned: Point2D[] = new Array(n);
  let sqErr = 0;
  for (let i = 0; i < n; i++) {
    const x0 = source[i].x - sx;
    const x1 = source[i].y - sy;
    const ax = r00 * x0 + r01 * x1 + tx;
    const ay = r10 * x0 + r11 * x1 + ty;
    aligned[i] = { x: ax, y: ay };
    const dx = ax - target[i].x;
    const dy = ay - target[i].y;
    sqErr += w[i] * (dx * dx + dy * dy);
  }

  // Translation vector t such that aligned = R * source + t
  const transX = tx - (r00 * sx + r01 * sy);
  const transY = ty - (r10 * sx + r11 * sy);

  // Diagnostic scale ratio: mental RMS radius / true RMS radius (>1 means user thinks city is larger)
  const diagnosticScaleRatio =
    normTargetSq > 1e-12 ? Math.sqrt(normSourceSq / normTargetSq) : 1;

  return {
    aligned,
    rotationMatrix: [
      [r00, r01],
      [r10, r11],
    ],
    translation: { x: transX, y: transY },
    wasReflected,
    diagnosticScaleRatio,
    rmsdKm: Math.sqrt(sqErr / wSum),
  };
}
