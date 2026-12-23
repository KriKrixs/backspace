import { describe, it, expect } from 'vitest';
import { pingUrl, slotMinute, utcDay } from './schedule.js';

describe('utcDay', () => {
  it('formats a UTC calendar day', () => {
    expect(utcDay(new Date('2026-09-06T23:59:59Z'))).toBe('2026-09-06');
    expect(utcDay(new Date('2026-09-06T00:00:00Z'))).toBe('2026-09-06');
  });
});

describe('slotMinute', () => {
  it('is stable per id and inside a day', () => {
    const a = slotMinute('3f6c9e2a-0000-4000-8000-000000000000');
    expect(a).toBe(slotMinute('3f6c9e2a-0000-4000-8000-000000000000'));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1440);
    expect(slotMinute('other')).not.toBe(a);
  });

  it('reads enough of the digest to tell two close ids apart', () => {
    // These two strings hash to the same first two bytes, so a slot derived
    // from a 16-bit read gives them the same minute. The slot has to look at
    // more of the digest than that, both to keep instances spread out and to
    // keep the modulo bias off the early hours of the day.
    expect(slotMinute('slot-probe-164')).not.toBe(slotMinute('slot-probe-408'));
  });
});

describe('pingUrl', () => {
  it('does not double a trailing slash', () => {
    expect(pingUrl('https://hub.test')).toBe('https://hub.test/v1/ping');
    expect(pingUrl('https://hub.test/')).toBe('https://hub.test/v1/ping');
  });
});
