const minuteMs = 60_000;

/**
 * The time since a thread's newest activity, in its largest whole unit: "now"
 * in the first minute, then minutes, hours and days, and weeks from the third.
 */
export function threadAge(activityAt: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(activityAt)) / minuteMs);
  if (!(minutes >= 1)) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days < 21 ? `${days}d` : `${Math.floor(days / 7)}w`;
}
