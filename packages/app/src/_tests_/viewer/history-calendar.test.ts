import assert from "node:assert/strict";
import { test } from "node:test";

const { DateTimeFormat } = Intl;

/** The day of a time for a reader whose locale gives another calendar. */
async function dayIn(t: { after: (done: () => void) => void }, locale: string) {
  t.after(() => {
    Intl.DateTimeFormat = DateTimeFormat;
  });
  Intl.DateTimeFormat = new Proxy(DateTimeFormat, {
    construct: (format, [, options]) =>
      new format(locale, options as Intl.DateTimeFormatOptions),
  });
  const { publishedDay } = await import("../../viewer/resolution");
  return publishedDay;
}

test("a day names its year by the reader's own calendar, whose year can end inside a Gregorian year", async (t) => {
  const day = await dayIn(t, "en-US-u-ca-islamic-umalqura");
  const now = new Date("2026-12-27T12:00:00Z");
  // Both days are 12 Rajab, of the years 1448 and 1447.
  assert.doesNotMatch(day("2026-12-21T12:00:00Z", now), /144/);
  assert.match(day("2026-01-01T12:00:00Z", now), /1447/);
});
