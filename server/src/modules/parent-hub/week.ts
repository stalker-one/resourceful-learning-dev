const TZ = 'Europe/London';

export function londonYmd(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDaysYmd(ymd: string, days: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

export function weekdayMon0(ymd: string): number {
  const [year, month, day] = ymd.split('-').map(Number);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (dow + 6) % 7;
}

export function weekDates(now = new Date()): string[] {
  const today = londonYmd(now);
  const monday = addDaysYmd(today, -weekdayMon0(today));
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(monday, i));
}
