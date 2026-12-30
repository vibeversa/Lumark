import { describe, it, expect } from 'vitest';
import {
  resolveSheetGesture,
  SHEET_COLLAPSE_THRESHOLD_PX,
  SHEET_DISMISS_THRESHOLD_PX,
  SHEET_EXPAND_THRESHOLD_PX,
} from './useExpandableSheet';

describe('resolveSheetGesture', () => {
  it('expands a collapsed sheet when dragged upward past threshold', () => {
    expect(resolveSheetGesture(false, -SHEET_EXPAND_THRESHOLD_PX)).toBe('expand');
    expect(resolveSheetGesture(false, -120)).toBe('expand');
    expect(resolveSheetGesture(false, -(SHEET_EXPAND_THRESHOLD_PX - 1))).toBe('none');
  });

  it('dismisses a collapsed sheet when dragged downward past threshold', () => {
    expect(resolveSheetGesture(false, SHEET_DISMISS_THRESHOLD_PX)).toBe('dismiss');
    expect(resolveSheetGesture(false, 150)).toBe('dismiss');
    expect(resolveSheetGesture(false, SHEET_DISMISS_THRESHOLD_PX - 1)).toBe('none');
  });

  it('collapses an expanded sheet when dragged downward past threshold instead of dismissing immediately', () => {
    expect(resolveSheetGesture(true, SHEET_COLLAPSE_THRESHOLD_PX)).toBe('collapse');
    expect(resolveSheetGesture(true, 160)).toBe('collapse');
    expect(resolveSheetGesture(true, SHEET_COLLAPSE_THRESHOLD_PX - 1)).toBe('none');
  });

  it('ignores upward drags when already expanded', () => {
    expect(resolveSheetGesture(true, -120)).toBe('none');
  });
});
