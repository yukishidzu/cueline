import { describe, expect, it } from 'vitest';
import { findPopoverPosition } from '../src/geometry';

const popover = { width: 240, height: 120 };
const viewport = { width: 1280, height: 800 };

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
