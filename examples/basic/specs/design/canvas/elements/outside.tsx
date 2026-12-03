import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { REMOVED_SCREENS } from "../../parts/nav_data.js";
import { OUTCOME_PAGES } from "../outcomes/parts/destinations.js";
import { INVOICE, invoiceFrames } from "../outcomes/parts/invoice.js";
import { InvoiceInspect } from "../outcomes/parts/invoice_inspect.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import {
  ElementPill,
  ElementSelection,
  elementSelectionOverlays,
} from "../parts/selection.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { elementDesignMetadata } from "./parts/metadata.js";
import { INVOICE_PAY, WELCOME_ELEMENTS } from "./parts/records.js";
import { WelcomeElementStage } from "./parts/stage.js";

/** Welcome's heading, which a first click selects at once. */
const HEADING = WELCOME_ELEMENTS.heading;

/**
 * Welcome's heading selected by a first click on Mobile · Light: no
 * component holds it, so the click selects the element at once. Inspect's
 * Layers tree marks its row, the chip names the screen, and the source is
 * Welcome's file. On a phone, the pill names the element and the screen.
 */
function Heading({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <WelcomeElementStage
      design={CANVAS_PAGES.elementOutside}
      overlay={<ElementSelection element={HEADING} />}
      panel={
        <WelcomeInspect
          design={CANVAS_PAGES.elementOutside}
          element={HEADING}
          initial="selection"
        />
      }
      pill={<ElementPill element={HEADING} />}
      viewport={viewport}
    />
  );
}

/**
 * Invoice, an HTML screen that renders no component, at 100% on Mobile ·
 * Light, with its pay button selected by a first click on Inspect. Its
 * template authors the button, so the source gives the button's own line,
 * and the Layers tree lists element rows alone. The catalogue keeps the
 * Changes filter, which opened the moved Invoice.
 */
function InvoiceButton({ viewport }: { viewport: ArtboardViewport }) {
  return (
    <CanvasShell
      catalogue={{
        filter: "changes",
        activeKey: "invoice",
        targets: {
          "example/tour": CANVAS_PAGES.useCase,
          [REMOVED_SCREENS.farewell.key]: OUTCOME_PAGES.removedInspect,
        },
      }}
      compactZoom={FITS.phone}
      design={CANVAS_PAGES.elementOutsideInvoice}
      entry={INVOICE}
      panel={<InvoiceInspect element={INVOICE_PAY} />}
      pill={<ElementPill element={INVOICE_PAY} />}
      tab="inspect"
      viewport={viewport}
      zoom={100}
    >
      <CanvasStage
        entry={INVOICE}
        frames={invoiceFrames()}
        overlays={elementSelectionOverlays(INVOICE_PAY)}
        pan="end"
        picked={INVOICE_PAY.frame.id}
        selected={INVOICE_PAY.frame.id}
        zoom={100}
      />
    </CanvasShell>
  );
}

export const elementOutsideScreen = defineScreen({
  ...elementDesignMetadata,
  description:
    "Welcome's heading selected by a first click on Mobile · Light: no component holds it, so the click selects the element at once. Inspect's Layers tree opens its path from Welcome's top element, its chip names the screen, and the source is Welcome's file. On a phone, the pill names the element and the screen.",
  ...artboardStates(
    {
      state: "heading",
      title: "Welcome · heading",
      desktop: <Heading viewport="desktop" />,
      mobile: <Heading viewport="mobile" />,
    },
    [
      {
        colorSchemes: elementDesignMetadata.colorSchemes,
        description:
          "Invoice, an HTML screen without components, with its pay button selected by a first click: the Layers tree lists element rows alone, and Inspect gives the button's tag, id, and class, and its own line in Invoice's template.",
        desktop: <InvoiceButton viewport="desktop" />,
        mobile: <InvoiceButton viewport="mobile" />,
        slug: "invoice",
        title: "Invoice · pay button",
      },
    ],
  ),
  slug: "outside",
  rationale:
    "Content outside every component has no component to select first, so a click there selects its element at once, and a screen built without components stays inspectable.",
  title: "Element outside components",
});
