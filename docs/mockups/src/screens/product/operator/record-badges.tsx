import { Badge } from "../../../entries/design/badge.mockup";
import { billing } from "../../../fixtures/product-states";

/**
 * A workspace's plan as a badge: Team in the success tone and Free in the
 * neutral one. The word carries the plan; the tone only repeats it.
 */
export function PlanBadge({
  plan,
  instance,
}: {
  plan: string;
  instance: string;
}) {
  return (
    <Badge
      moklyInstance={instance}
      label={plan}
      tone={plan === billing.plan ? "success" : "neutral"}
    />
  );
}

/** How a build ended or where a publication stands, as its status badge. */
const results = {
  Published: "success",
  Ready: "success",
  Running: "neutral",
  Queued: "neutral",
  Superseded: "neutral",
  Cancelled: "neutral",
  "Timed out": "warning",
  Failed: "danger",
} as const;

/**
 * A build's result or a publication's state as a badge with a dot. The word
 * carries the result, so the tone never says it alone.
 */
export function ResultBadge({
  result,
  instance,
}: {
  result: keyof typeof results;
  instance: string;
}) {
  return (
    <Badge moklyInstance={instance} label={result} tone={results[result]} dot />
  );
}

/** Whether a word is a result the badge knows. */
export function isResult(word: string): word is keyof typeof results {
  return word in results;
}
