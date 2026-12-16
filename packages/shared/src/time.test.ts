import { describe, expect, it } from 'vitest';
import { adjustForQuietHours, fromIstParts, getIstParts, isInQuietHours } from './time.js';

describe('IST Quiet Hours Utility', () => {
  const config = { quietStartHour: 20, quietEndHour: 8 };

  it('treats 10:00 PM IST as quiet hours and defers to 8:00 AM IST next day', () => {
    const tenPmIst = fromIstParts(2026, 11, 16, 22, 0, 0);
    expect(isInQuietHours(tenPmIst, config)).toBe(true);

    const { scheduledAt, wasDeferred } = adjustForQuietHours(tenPmIst, config);
    expect(wasDeferred).toBe(true);

    const parts = getIstParts(scheduledAt);
    expect(parts.year).toBe(2026);
    expect(parts.month).toBe(11);
    expect(parts.day).toBe(17);
    expect(parts.hour).toBe(8);
    expect(parts.minute).toBe(0);
  });

  it('treats 6:30 AM IST as quiet hours and defers to 8:00 AM IST same day', () => {
    const sixThirtyAmIst = fromIstParts(2026, 11, 16, 6, 30, 0);
    expect(isInQuietHours(sixThirtyAmIst, config)).toBe(true);

    const { scheduledAt, wasDeferred } = adjustForQuietHours(sixThirtyAmIst, config);
    expect(wasDeferred).toBe(true);

    const parts = getIstParts(scheduledAt);
    expect(parts.day).toBe(16);
    expect(parts.hour).toBe(8);
    expect(parts.minute).toBe(0);
  });

  it('allows 2:00 PM IST without deferral', () => {
    const twoPmIst = fromIstParts(2026, 11, 16, 14, 0, 0);
    expect(isInQuietHours(twoPmIst, config)).toBe(false);

    const { scheduledAt, wasDeferred } = adjustForQuietHours(twoPmIst, config);
    expect(wasDeferred).toBe(false);
    expect(scheduledAt.getTime()).toBe(twoPmIst.getTime());
  });
});
