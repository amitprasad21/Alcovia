import { formatIst, fromIstParts, getIstParts } from '@alcovia/shared';
import { prisma } from '../lib/prisma.js';

export class ClockService {
  async getOffsetMinutes(): Promise<number> {
    const row = await prisma.demoClock.upsert({
      where: { key: 'DEFAULT' },
      update: {},
      create: { key: 'DEFAULT', offsetMinutes: 0 },
    });
    return row.offsetMinutes;
  }

  async getNow(): Promise<Date> {
    const offsetMinutes = await this.getOffsetMinutes();
    return new Date(Date.now() + offsetMinutes * 60_000);
  }

  async getState() {
    const realTime = new Date();
    const offsetMinutes = await this.getOffsetMinutes();
    const simulatedTime = new Date(realTime.getTime() + offsetMinutes * 60_000);
    return {
      realTime: realTime.toISOString(),
      simulatedTime: simulatedTime.toISOString(),
      offsetMinutes,
      istFormatted: formatIst(simulatedTime),
      isSimulated: offsetMinutes !== 0,
    };
  }

  async advanceByMinutes(minutes: number) {
    const current = await this.getOffsetMinutes();
    const next = current + minutes;
    await prisma.demoClock.upsert({
      where: { key: 'DEFAULT' },
      update: { offsetMinutes: next },
      create: { key: 'DEFAULT', offsetMinutes: next },
    });
    return this.getState();
  }

  /**
   * Jump the demo clock to a specific IST hour (e.g. 20 for 8 PM, 8 for 8 AM next day).
   */
  async advanceToIstHour(targetHour: number, forceNextDay = false) {
    const now = await this.getNow();
    const parts = getIstParts(now);
    const shouldAddDay = forceNextDay || parts.hour >= targetHour;
    const targetUtc = fromIstParts(
      parts.year,
      parts.month,
      parts.day + (shouldAddDay ? 1 : 0),
      targetHour,
      0,
      0,
    );
    const diffMinutes = Math.max(1, Math.ceil((targetUtc.getTime() - now.getTime()) / 60_000));
    return this.advanceByMinutes(diffMinutes);
  }

  async reset() {
    await prisma.demoClock.upsert({
      where: { key: 'DEFAULT' },
      update: { offsetMinutes: 0 },
      create: { key: 'DEFAULT', offsetMinutes: 0 },
    });
    return this.getState();
  }
}

export const clockService = new ClockService();
