import { defineScreen } from "@mokly/mokly";

import {
  ViewerPresenceFollowingScreen,
  ViewerPresenceManyScreen,
  ViewerPresenceReconnectingScreen,
  ViewerPresenceScreen,
} from "../../../../screens/product/viewer/presence-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerPresenceScreen,
  many: ViewerPresenceManyScreen,
  following: ViewerPresenceFollowingScreen,
  reconnecting: ViewerPresenceReconnectingScreen,
};

export default defineScreen({
  title: "Standalone · Presence",
  description:
    "Standalone — two people: Maya Chen has the same screen open, so the bar draws her avatar before History, in her colour. Her avatar opens her menu with Go to and Follow. Alone, the bar draws no people, as Standalone shows, and a reader who is not signed in sees none. A phone draws the people as one control before More, and its touch sends no cursor.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/product-mockups-viewer-presence.md",
    "docs/protocol/cloud/live-channel.md",
  ],
  tags: ["product", "canvas", "viewer", "presence"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "many", "following", "reconnecting"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "many",
      title: "Standalone · Presence · Many people",
      description:
        "Standalone — seven others have the project open. The full bar draws the first three to arrive and the count of the rest, which opens the list of people; the compact bar draws one control with the first avatar and the count of the rest. Each person draws in one of the eight people colours, which comes from their user ID.",
      tags: ["product", "canvas", "viewer", "presence"],
      props: { state: "many" },
    },
    {
      slug: "following",
      title: "Standalone · Presence · Following",
      description:
        "Standalone — the reader follows Alex, so the view moved with Alex's onto pull request #1 and moves with Alex's screen, zoom and pan. The bar says Following Alex, with Stop, and Alex's avatar carries a ring in Alex's colour. A pan, a zoom, a press on another screen or a key press also stops it.",
      tags: ["product", "canvas", "viewer", "presence"],
      props: { state: "following" },
    },
    {
      slug: "reconnecting",
      title: "Standalone · Presence · Reconnecting",
      description:
        "Standalone — the live channel reconnects. The bar keeps the people it last knew, faded and disabled, with Reconnecting before them, until the channel opens or their presence expires. Cursors and selections hide meanwhile. A phone says Reconnecting to assistive technology only.",
      tags: ["product", "canvas", "viewer", "presence"],
      props: { state: "reconnecting" },
    },
  ],
});
