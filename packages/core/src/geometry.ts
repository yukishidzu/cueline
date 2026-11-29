import type { Placement } from '@cueline/schema';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
}

export interface PositionInput {
  targets: Rect[];
  primaryIndex: number;
  viewport: { width: number; height: number };
  popover: { width: number; height: number };
  placement?: Placement;
  previous?: { x: number; y: number };
}

export interface PositionResult {
  x: number;
  y: number;
  placement: 'top' | 'bottom' | 'left' | 'right' | 'center' | 'docked';
  docked: boolean;
}

type Candidate = { x: number; y: number; placement: PositionResult['placement'] };

const margin = 12;
const gap = 14;
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export interface DockFit {
  side: 'top' | 'bottom';
  y: number;
  height: number;
}

export function fitDockPosition(
  targets: Rect[],
  viewport: { width: number; height: number },
  naturalHeight: number,
): DockFit | null {
  if (!targets.length) return null;
  const topSpace = Math.min(...targets.map((target) => target.y)) - 24;
  const bottomSpace = viewport.height - Math.max(...targets.map((target) => target.y + target.height)) - 24;
  const free = Math.max(topSpace, bottomSpace);
  if (free < 120) return null;
  const height = Math.min(naturalHeight, free);
  const side = topSpace >= bottomSpace ? 'top' : 'bottom';
  return {
    side,
    height,
    y: side === 'top' ? 12 : viewport.height - height - 12,
  };
}

export function findPopoverPosition(input: PositionInput): PositionResult {
  const { viewport, popover, targets, placement = 'auto', previous } = input;
  const width = Math.min(popover.width, viewport.width - margin * 2);
  const height = Math.min(popover.height, viewport.height - margin * 2);
  const dock = (): PositionResult => ({
    x: (viewport.width - width) / 2,
    y: viewport.height - height - margin,
    placement: 'docked',
    docked: true,
  });
  if (viewport.width < 640) return dock();
  const primary = targets[input.primaryIndex] ?? targets[0];
  if (!primary || placement === 'center') {
    return {
      x: (viewport.width - width) / 2,
      y: (viewport.height - height) / 2,
      placement: 'center',
      docked: false,
    };
  }

  const obstacles = targets.map((rect) => ({
    x: rect.x - gap,
    y: rect.y - gap,
    width: rect.width + gap * 2,
    height: rect.height + gap * 2,
  }));
  const center = { x: primary.x + primary.width / 2, y: primary.y + primary.height / 2 };
  const candidates: Candidate[] = [];
  const sides = placement === 'auto' ? ['bottom', 'top', 'right', 'left'] as const : [placement];
  for (const side of sides) {
    const positions: Candidate[] = side === 'bottom' || side === 'top'
      ? [-1, 0, 1].map((offset) => ({
          x: center.x - width / 2 + offset * (width / 2 - 24),
          y: side === 'bottom' ? primary.y + primary.height + gap : primary.y - height - gap,
          placement: side,
        }))
      : [-1, 0, 1].map((offset) => ({
          x: side === 'right' ? primary.x + primary.width + gap : primary.x - width - gap,
          y: center.y - height / 2 + offset * (height / 2 - 24),
          placement: side,
        }));
    candidates.push(...positions);
  }

  if (placement === 'auto') {
    const xs = [...new Set([margin, viewport.width - width - margin, ...targets.flatMap((r) => [r.x - gap, r.x + r.width + gap])])];
    const ys = [...new Set([margin, viewport.height - height - margin, ...targets.flatMap((r) => [r.y - gap, r.y + r.height + gap])])];
    for (let xi = 0; xi < xs.length - 1; xi++) {
      for (let yi = 0; yi < ys.length - 1; yi++) {
        const left = xs[xi]!;
        const top = ys[yi]!;
        const right = xs[xi + 1]!;
        const bottom = ys[yi + 1]!;
        if (right - left >= width && bottom - top >= height) {
          candidates.push({ x: (left + right - width) / 2, y: (top + bottom - height) / 2, placement: 'center' });
        }
      }
    }
    candidates.push(
      { x: margin, y: margin, placement: 'center' },
      { x: viewport.width - width - margin, y: margin, placement: 'center' },
      { x: margin, y: viewport.height - height - margin, placement: 'center' },
      { x: viewport.width - width - margin, y: viewport.height - height - margin, placement: 'center' },
      { x: (viewport.width - width) / 2, y: (viewport.height - height) / 2, placement: 'center' },
    );
  }

  let best: (Candidate & { score: number; clean: boolean }) | undefined;
  for (const raw of candidates) {
    const candidate = {
      ...raw,
      x: clamp(raw.x, margin, viewport.width - width - margin),
      y: clamp(raw.y, margin, viewport.height - height - margin),
    };
    const area = obstacles.reduce((sum, obstacle) => sum + overlap({ ...candidate, width, height }, obstacle), 0);
    const distance = Math.hypot(candidate.x + width / 2 - center.x, candidate.y + height / 2 - center.y);
    const hysteresis = previous && candidate.placement === previousSide(previous, primary) ? 20 : 0;
    const score = area * 1000 + distance - hysteresis;
    if (!best || score < best.score) best = { ...candidate, score, clean: area === 0 };
  }
  if (!best || !best.clean) return dock();
  return { x: best.x, y: best.y, placement: best.placement, docked: false };
}

function previousSide(previous: { x: number; y: number }, target: Rect): Candidate['placement'] {
  const centerX = previous.x;
  const centerY = previous.y;
  if (centerY > target.y + target.height) return 'bottom';
  if (centerY + 100 < target.y) return 'top';
  if (centerX > target.x + target.width) return 'right';
  if (centerX + 100 < target.x) return 'left';
  return 'center';
}
