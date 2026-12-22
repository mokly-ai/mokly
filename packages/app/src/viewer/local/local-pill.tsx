import { Action } from "../../components/action";
import type { CheckoutName, CheckoutShows } from "../../local/host-view";
import { checkoutWords } from "../../local/host-view";
import { useCompactBar } from "../bar-width";
import {
  PillChevron,
  PillGlyph,
  PillReference,
  PublicationPill,
} from "../pill";
import { compactName } from "../resolution";

import { CheckoutMark } from "./local-glyphs";

/** The pill's word while a checkout's screens are live, beside its mark. */
const localWord = "Local";

/** What the pill says of the host: Local, or the host state's word. */
function shownWord(shows: CheckoutShows): string {
  return shows === "local" ? localWord : checkoutWords[shows];
}

/** The pill's name and tooltip: the checkout's name and what the pill says. */
function checkoutLabel(name: string, shows: CheckoutShows): string {
  return `${name}, ${shownWord(shows)}`;
}

/**
 * What the full pill says after the name: the hairline, the host state's
 * mark with its word, and the chevron.
 */
function CheckoutState({ shows }: { shows: CheckoutShows }) {
  return (
    <span className="fo-top-state">
      <span className="fo-checkout-rule" />
      <CheckoutMark shows={shows} />
      <span className="fo-checkout-word">{shownWord(shows)}</span>
      <PillChevron />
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
            {compact && <CheckoutMark shows={shows} />}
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
