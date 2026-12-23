import { defineScreen } from "@mokly/mokly";

import {
  AgentContextFilesScreen,
  AgentContextInstanceScreen,
  AgentContextRemovedScreen,
  AgentContextScreen,
  AgentContextScreenOnlyScreen,
} from "../../../../../../screens/product/viewer/agent-context-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentContextScreen,
  instance: AgentContextInstanceScreen,
  screen: AgentContextScreenOnlyScreen,
  files: AgentContextFilesScreen,
  removed: AgentContextRemovedScreen,
};

export default defineScreen({
  title: "Agent · Context",
  description:
    'Agent — Cal selected the hero\'s Get started button on the canvas and wrote "Round the corners of this a little more". The chip button.hero-action in Home stands first over his message, with Remove. The context goes to Claude with the message.',
  tags: ["product", "canvas", "viewer", "agent", "context"],
  useCasePaths: ["app/flows/agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "instance", "screen", "files", "removed"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "instance",
      title: "Agent · Context · Component",
      description:
        "Agent — Cal selected the hero, an instance of the Hero component. The chip names the component: Hero in Home.",
      tags: ["product", "canvas", "viewer", "agent", "context"],
      props: { state: "instance" },
    },
    {
      slug: "screen",
      title: "Agent · Context · Screen",
      description:
        "Agent — nothing is selected. The chip names the screen and its frame: Home, Desktop · Light.",
      tags: ["product", "canvas", "viewer", "agent", "context"],
      props: { state: "screen" },
    },
    {
      slug: "files",
      title: "Agent · Context · With files",
      description:
        "Agent — the context chip stands first, then the screenshot and the console log that Cal attached.",
      tags: ["product", "canvas", "viewer", "agent", "context", "attach"],
      props: { state: "files" },
    },
    {
      slug: "removed",
      title: "Agent · Context · Removed",
      description:
        "Agent — Cal pressed Remove on the chip. The message goes with no context. A new selection or a new screen brings the chip back.",
      tags: ["product", "canvas", "viewer", "agent", "context"],
      props: { state: "removed" },
    },
  ],
});
