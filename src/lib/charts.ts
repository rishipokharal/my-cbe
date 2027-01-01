export interface CurvePoint {
  x: number;
  y: number;
  value: number;
  label: string;
  date?: string;
}

/**
 * Smooth Catmull-Rom -> cubic Bezier SVG path matching sample-ui.html charts.
 */
export function buildSmoothBezierPath(points: CurvePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  }
  let d = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/**
 * Pixel-clamped tooltip X position so frosted-glass tooltips never clip
 * off the left or right edge of their card container.
 */
export function computeTooltipLeftStyle(
  tipEl: HTMLElement | null,
  pctX: number
): string {
  const parent = tipEl?.parentElement;
  if (parent && parent.clientWidth && tipEl?.offsetWidth) {
    const pw = parent.clientWidth;
    const half = tipEl.offsetWidth / 2 + 4;
    const rawX = (pctX / 100) * pw;
    const safeX = Math.min(Math.max(half, rawX), Math.max(half, pw - half));
    return `${safeX.toFixed(1)}px`;
  }
  return `${Math.min(78, Math.max(22, pctX)).toFixed(1)}%`;
}
