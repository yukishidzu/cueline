import { describe, expect, it } from 'vitest';
import { findPopoverPosition, fitDockPosition } from '../src/geometry';

const popover = { width: 240, height: 120 };
const viewport = { width: 1280, height: 800 };

const overlap = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

describe('findPopoverPosition', () => {
  it('places a popover near one target without overlap', () => {
    const target = { x: 500, y: 300, width: 160, height: 80 };
    const result = findPopoverPosition({ targets: [target], primaryIndex: 0, viewport, popover });
    expect(result.docked).toBe(false);
    expect(result.y).toBeGreaterThanOrEqual(target.y + target.height);
  });

  it('finds free space with three targets in separate corners', () => {
    const targets = [
      { x: 20, y: 20, width: 180, height: 100 },
      { x: 1080, y: 20, width: 180, height: 100 },
      { x: 20, y: 680, width: 180, height: 100 },
    ];
    const result = findPopoverPosition({ targets, primaryIndex: 0, viewport, popover });
    expect(result.docked).toBe(false);
    expect(result.x).toBeGreaterThanOrEqual(12);
    expect(result.x + popover.width).toBeLessThanOrEqual(1268);
  });

  it('never covers side-by-side cards with a tall popover', () => {
    const targets = [
      { x: 96, y: 508, width: 349, height: 156 },
      { x: 458, y: 508, width: 349, height: 156 },
      { x: 819, y: 508, width: 349, height: 156 },
    ];
    const tall = { width: 360, height: 315 };
    const result = findPopoverPosition({ targets, primaryIndex: 0, viewport: { width: 1280, height: 900 }, popover: tall });
    expect(result.docked).toBe(false);
    const placed = { x: result.x, y: result.y, ...tall };
    for (const target of targets) expect(overlap(placed, target)).toBe(0);
  });

  it.each(['top', 'bottom', 'left', 'right'] as const)('honors explicit %s placement without overlap', (placement) => {
    const target = { x: 500, y: 300, width: 240, height: 100 };
    const result = findPopoverPosition({ targets: [target], primaryIndex: 0, viewport, popover, placement });
    expect(result.placement).toBe(placement);
    expect(result.docked).toBe(false);
    expect(overlap({ x: result.x, y: result.y, ...popover }, target)).toBe(0);
  });

  it('fits a docked sheet into the free space above wide targets', () => {
    const targets = [
      { x: 24, y: 308.86, width: 271, height: 156 },
      { x: 307, y: 308.86, width: 271, height: 156 },
      { x: 590, y: 308.86, width: 271, height: 156 },
    ];
    const fit = fitDockPosition(targets, { width: 900, height: 700 }, 315.48)!;
    expect(fit.side).toBe('top');
    expect(fit.y + fit.height).toBeLessThanOrEqual(308.86);
    expect(overlap({ x: 270, y: fit.y, width: 360, height: fit.height }, targets[0]!)).toBe(0);
  });

  it('fits a full docked sheet above a mobile stack', () => {
    const targets = [
      { x: 24, y: 347.38, width: 327, height: 156 },
      { x: 24, y: 515.38, width: 327, height: 136.5 },
      { x: 24, y: 663.88, width: 327, height: 136.5 },
    ];
    const fit = fitDockPosition(targets, { width: 390, height: 844 }, 315.48)!;
    expect(fit.side).toBe('top');
    expect(fit.height).toBe(315.48);
    expect(fit.y + fit.height).toBeLessThanOrEqual(347.38);
  });

  it('docks the popover on narrow mobile screens', () => {
    const result = findPopoverPosition({
      targets: [{ x: 20, y: 100, width: 300, height: 80 }],
      primaryIndex: 0,
      viewport: { width: 390, height: 844 },
      popover,
    });
    expect(result.docked).toBe(true);
    expect(result.y).toBe(844 - popover.height - 12);
  });

  it('centers targetless steps', () => {
    const result = findPopoverPosition({ targets: [], primaryIndex: 0, viewport, popover });
    expect(result).toMatchObject({ x: 520, y: 340, placement: 'center' });
  });
});
