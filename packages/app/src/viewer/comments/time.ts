/** When a comment was written, as its row and the thread show it. */
export interface CommentTime {
  /** The short age, such as `2h`. */
  label: string;
  /** The whole time, which the age's tooltip gives. */
  whole: string;
  /** The ISO 8601 instant of the `time` element. */
  at: string;
}

const wholeFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dayFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
});

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

/**
 * The age of `at` at `now`: minutes, hours and days up to a week, such as
 * `25m`, `2h` and `3d`, then the day, such as `15 Dec`. A time under a
 * minute old, or a time ahead of a clock that runs late, shows `now`.
 */
export function commentTime(at: string, now: number): CommentTime {
  const time = Date.parse(at);
  const age = now - time;
  const label =
    age < minute
      ? "now"
      : age < hour
        ? String(Math.floor(age / minute)) + "m"
        : age < day
          ? String(Math.floor(age / hour)) + "h"
          : age < 7 * day
            ? String(Math.floor(age / day)) + "d"
            : dayFormat.format(time);
  return { label, whole: wholeFormat.format(time), at };
}
