export interface StrictDateSlot {
  offsetDays: number;
  month: number;
  day: number;
  dateLabel: string; // "11.10"
  isoKey: string; // "11-10"
  role: 'before' | 'center' | 'after';
  id: string;
}

const MONTH_NAMES_EN = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateLabel(month: number, day: number): string {
  return `${pad2(month)}.${pad2(day)}`;
}

export function formatIsoKey(month: number, day: number): string {
  return `${pad2(month)}-${pad2(day)}`;
}

export function formatMonthEn(month: number): string {
  return MONTH_NAMES_EN[(month - 1 + 12) % 12] ?? 'NOV';
}

export function getDaysInMonth(month: number, leapYear = false): number {
  const year = leapYear ? 2024 : 2026;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Generates strictly consecutive calendar dates around (month, day):
 * - beforeCount days strictly before: -beforeCount .. -1 (e.g., 11.10 .. 11.16)
 * - center: 0 (e.g., 11.17)
 * - afterCount days strictly after: +1 .. +afterCount (e.g., 11.18 .. 11.24)
 */
export function getStrictWindowDates(
  month: number,
  day: number,
  beforeCount = 7,
  afterCount = 7
): StrictDateSlot[] {
  const isFeb29 = month === 2 && day === 29;
  const refYear = isFeb29 ? 2024 : 2026;
  const clampedDay = Math.min(day, getDaysInMonth(month, isFeb29));
  const baseDate = new Date(Date.UTC(refYear, month - 1, clampedDay));

  const slots: StrictDateSlot[] = [];

  for (let offset = -beforeCount; offset <= afterCount; offset++) {
    const d = new Date(baseDate.getTime() + offset * 86400000);
    const m = d.getUTCMonth() + 1;
    const da = d.getUTCDate();
    const role: 'before' | 'center' | 'after' =
      offset < 0 ? 'before' : offset === 0 ? 'center' : 'after';

    slots.push({
      offsetDays: offset,
      month: m,
      day: da,
      dateLabel: formatDateLabel(m, da),
      isoKey: formatIsoKey(m, da),
      role,
      id: offset === 0 ? 'center' : offset < 0 ? `before-${Math.abs(offset)}` : `after-${offset}`,
    });
  }

  return slots;
}

export function computeExportPixels(
  unit: 'mm' | 'px',
  width: number,
  height: number,
  dpi: number
): { widthPx: number; heightPx: number; aspectRatio: number } {
  const safeW = Math.max(10, width);
  const safeH = Math.max(10, height);
  const safeDpi = Math.max(72, Math.min(300, dpi));

  if (unit === 'px') {
    return {
      widthPx: Math.round(safeW),
      heightPx: Math.round(safeH),
      aspectRatio: safeW / safeH,
    };
  }

  // 1 inch = 25.4 mm
  const widthPx = Math.round((safeW / 25.4) * safeDpi);
  const heightPx = Math.round((safeH / 25.4) * safeDpi);
  return {
    widthPx,
    heightPx,
    aspectRatio: safeW / safeH,
  };
}
