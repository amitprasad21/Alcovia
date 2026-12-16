const IST_OFFSET_MS = 330 * 60 * 1000;

export interface QuietHoursConfig {
  quietStartHour: number; // 0-23 in IST (default 20 = 8 PM)
  quietEndHour: number;   // 0-23 in IST (default 8 = 8 AM)
}

export interface IstParts {
  year: number;
  month: number; // 0-11
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/**
 * Extract wall-clock components in Asia/Kolkata (IST, UTC+05:30)
 * regardless of the host operating system's local timezone.
 */
export function getIstParts(date: Date): IstParts {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(),
    day: ist.getUTCDate(),
    hour: ist.getUTCHours(),
    minute: ist.getUTCMinutes(),
    second: ist.getUTCSeconds(),
  };
}

/**
 * Construct a UTC Date from Asia/Kolkata (IST) wall-clock components.
 */
export function fromIstParts(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
  second = 0,
): Date {
  return new Date(Date.UTC(year, month, day, hour, minute, second, 0) - IST_OFFSET_MS);
}

/**
 * Format a Date as a readable IST string (e.g. "16 Dec 2026, 20:00 IST").
 */
export function formatIst(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date) + ' IST';
}

/**
 * Returns true if the given instant falls inside IST quiet hours.
 */
export function isInQuietHours(date: Date, config: QuietHoursConfig): boolean {
  const { quietStartHour, quietEndHour } = config;
  if (quietStartHour === quietEndHour) return false;

  const { hour } = getIstParts(date);
  if (quietStartHour > quietEndHour) {
    // Overnight window (e.g. 20:00 -> 08:00)
    return hour >= quietStartHour || hour < quietEndHour;
  }
  // Same-day window (e.g. 13:00 -> 15:00)
  return hour >= quietStartHour && hour < quietEndHour;
}

/**
 * Given a target send time, if it falls inside IST quiet hours,
 * defer it to the next allowed instant (quietEndHour:00 IST) rather than skipping it.
 */
export function adjustForQuietHours(targetDate: Date, config: QuietHoursConfig): {
  scheduledAt: Date;
  wasDeferred: boolean;
} {
  if (!isInQuietHours(targetDate, config)) {
    return { scheduledAt: targetDate, wasDeferred: false };
  }

  const { year, month, day, hour } = getIstParts(targetDate);
  const { quietStartHour, quietEndHour } = config;

  // If overnight window and currently >= quietStartHour (e.g. 22:00 >= 20:00),
  // next allowed time is tomorrow at quietEndHour:00 IST.
  const addDay = quietStartHour > quietEndHour && hour >= quietStartHour ? 1 : 0;
  const scheduledAt = fromIstParts(year, month, day + addDay, quietEndHour, 0, 0);

  return { scheduledAt, wasDeferred: true };
}
