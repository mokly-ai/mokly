import {
  TOAST_LAYERS,
  Toast,
  ToastLiveRegion,
  toastStackAlign,
  toastStackDirection,
  toastViewportInset,
} from "@firna/ui/toast";
import type { ToastItem } from "@firna/ui/toast";

import { causes, providerMessages } from "../fixtures/product-states";

import { componentInput, componentMetadata } from "./metadata";
import { staticNoop } from "./static-controls";

/** The tones a toast takes, as the package names them. */
const toastTones = ["error", "info", "success", "warning"] as const;

/** Where the application's provider pins its stack. */
const placement = "bottom-center";

/**
 * A toast in its settled form: Firna's own `Toast` card with its tone icon and
 * its close control, after the live region has spoken and cleared, in the
 * stack that the application's provider pins at the bottom centre. The live
 * `ToastViewport` portals to the document body and renders nothing in static
 * markup, so this draws its region in the same place, fixed over the whole
 * surface with the package's own inset, stack and layer, and holds the
 * package's live regions empty, as they are once a toast has been announced.
 * A card toast stays until the reader closes it, so the drawing holds no
 * timer and its close control does nothing.
 */
export const toastInput = componentInput({
  ...componentMetadata(
    "Toast",
    "A message about a control, in the card at the bottom centre with its tone icon and close control.",
  ),
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["tone", "title"],
    properties: {
      tone: { enum: toastTones },
      title: { type: "string" },
      description: { type: "string" },
    },
  },
  props: {
    tone: "error",
    title: providerMessages.google.refused,
    description: causes.busy,
  },
  controls: {
    tone: {
      kind: "select",
      options: toastTones.map((value) => ({ label: value, value })),
    },
    title: { kind: "text" },
    description: { kind: "text" },
  },
  render: ({ tone, title, description }) => {
    const toast: ToastItem = {
      id: "toast",
      title,
      tone,
      duration: null,
      dismissible: true,
      variant: "card",
      ...(description === undefined ? {} : { description }),
    };
    return (
      <>
        <ToastLiveRegion toasts={[toast]} />
        <div
          role="region"
          aria-label="Notifications"
          style={{
            position: "fixed",
            zIndex: TOAST_LAYERS.viewport,
            display: "flex",
            flexDirection: toastStackDirection(placement),
            alignItems: toastStackAlign(placement),
            gap: 12,
            ...toastViewportInset(placement),
          }}
        >
          <Toast toast={toast} onDismiss={staticNoop} testID="firna-toast" />
        </div>
      </>
    );
  },
  variants: [
    {
      slug: "refused",
      title: "Start refused",
      props: {
        tone: "error",
        title: providerMessages.github.refused,
        description: causes.busy,
      },
    },
    {
      slug: "opens-soon",
      title: "Opens soon",
      props: {
        tone: "info",
        title: providerMessages.google.opensSoon,
        description: providerMessages.emailInstead,
      },
    },
  ],
});
