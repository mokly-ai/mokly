import { Action } from "../../components/action";
import type { CheckoutName, CheckoutShows } from "../../local/host-view";
import { checkoutMarks, checkoutWords } from "../../local/host-view";
import { useCompactBar } from "../bar-width";
import {
  PillChevron,
  PillGlyph,
  PillMarkSlot,
  PillReference,
  PublicationMeta,
  PublicationPill,
} from "../pill";
import type { PillStatus } from "../pill";
import { compactName } from "../resolution";

import { LocalMark } from "./local-glyphs";

/** The pill's word while a checkout's screens are live, beside its mark. */
const localWord = "Local";

/**
 * The mark that each host state takes in the pill while the screens are not
 * live, with the pill's word for it.
 */
const hostStatus = {
  starting: { state: checkoutMarks.starting, detail: checkoutWords.starting },
  failed: { state: checkoutMarks.failed, detail: checkoutWords.failed },
  stopped: { state: checkoutMarks.stopped, detail: checkoutWords.stopped },
} as const satisfies Record<Exclude<CheckoutShows, "local">, PillStatus>;

/** The pill's name and tooltip: the checkout's name and what the pill says. */
function checkoutLabel(name: string, shows: CheckoutShows): string {
  const words = shows === "local" ? localWord : hostStatus[shows].detail;
  return `${name}, ${words}`;
}

/**
 * What the full pill says after the name: the hairline, the Local mark with
 * its word and the chevron while the screens are live, or the host's state in
 * the publication pill's own form.
 */
function CheckoutState({ shows }: { shows: CheckoutShows }) {
  if (shows !== "local") return <PublicationMeta status={hostStatus[shows]} />;
  return (
    <span className="fo-top-state">
      <span className="fo-canvas-pill-rule" />
      <LocalMark />
      <span className="fo-top-state-detail">{localWord}</span>
      <PillChevron />
    </span>
  );
}

/** The compact pill's mark: the Local mark, or the host state's mark. */
function CompactMark({ shows }: { shows: CheckoutShows }) {
  if (shows !== "local")
    return <PillMarkSlot state={hostStatus[shows].state} />;
  return (
    <span className="fo-canvas-pill-mark">
      <LocalMark />
    </span>
  );
}

/**
 * The checkout pill: the publication pill's frame and parts around the
 * checkout's branch, or its folder's name in sans, with no short SHA, because
 * the stage shows the checkout's own files and no publication. The whole pill
 * is one quiet Button that opens the switcher. The full pill draws the
 * branch's glyph, the name and what it says of the host; the compact pill
 * draws the mark, the glyph, the name's compact form and the chevron. The
 * name and the pill's word are the Button's name and the pill's tooltip.
 */
export function CheckoutTrigger({
  checkout,
  shows,
  open,
  onOpen,
}: {
  checkout: CheckoutName;
  shows: CheckoutShows;
  open: boolean;
  onOpen: () => void;
}) {
  const compact = useCompactBar();
  const label = checkoutLabel(checkout.name, shows);
  const kind = checkout.branch ? "branch" : undefined;
  return (
    <PublicationPill title={label}>
      <Action
        label={label}
        tone="quiet"
        size="sm"
        block
        expanded={open}
        hasPopup="dialog"
        onPress={onOpen}
        testID="local-checkout"
        content={
          <span className="fo-canvas-pill-content">
            {compact && <CompactMark shows={shows} />}
            {kind && <PillGlyph kind={kind} />}
            <PillReference
              reference={
                compact && checkout.branch
                  ? compactName(checkout.name)
                  : checkout.name
              }
              kind={kind}
            />
            {compact ? <PillChevron /> : <CheckoutState shows={shows} />}
          </span>
        }
      />
    </PublicationPill>
  );
}
