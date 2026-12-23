import type { Viewport } from "@mokly/mokly";
import { AgentPrompt } from "@mokly/ui/agent-log";

import { attachedFiles } from "../../../fixtures/agent-attachments";
import { contextPrompt } from "../../../fixtures/agent-context";
import type { WorkSteps } from "../../../fixtures/agent-session";

import type { DraftChip } from "./agent-attachment-chips";
import { SentChips } from "./agent-attachment-chips";
import { FinishedPanel } from "./agent-branch-panel";
import { ContextChip } from "./agent-context-chip";
import type { ContextDraw, ContextLook } from "./agent-context-chip";
import { TurnReply, TurnWork, TurnWorking } from "./agent-log";
import { AgentPage } from "./agent-page";
import { agentPath } from "./agent-tabs";
import type { SampleSelection } from "./sample-screen";

/**
 * The drawings of the context of a message in the Agent tab, on Cal's agent
 * branch after his first turn. Cal selected a part of Home on the canvas,
 * and the composer shows the chip of that context first in its row: an
 * element, a component's instance, the screen alone, the context beside
 * files, the composer after Remove, and the sent message with its chip
 * while Claude works. `look` draws the chip as the compact pill or with the
 * attachment chip's face. Each is one screen component that renders in both
 * viewports.
 */

/** The drawings of the context, and of its attachment-face look. */
export const contextPath = agentPath + "/context";
export const contextFacePath = contextPath + "/face";

/** The files beside the context: the screenshot and the console log. */
const files: readonly DraftChip[] = [
  { file: attachedFiles.shot, state: "ready" },
  { file: attachedFiles.log, state: "ready" },
];

/** What the composer of a drawing holds, and what the canvas selects. */
interface ComposerDrawing {
  screen: string;
  selected?: SampleSelection;
  context?: ContextDraw;
  chips?: readonly DraftChip[];
}

/** Cal's branch after his first turn, with his message in the composer. */
function Composing({
  viewport,
  drawing,
}: {
  viewport: Viewport;
  drawing: ComposerDrawing;
}) {
  const { screen, selected, context, chips } = drawing;
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{
        kind: "live",
        edited: true,
        ...(selected === undefined ? {} : { selected }),
      }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          under={{
            kind: "composer",
            composer: {
              value: contextPrompt,
              attachments: {
                ...(context === undefined ? {} : { context }),
                ...(chips === undefined ? {} : { chips }),
              },
            },
          }}
        />
      }
    />
  );
}

/** The hero action, which Cal selected: an element in the pill. */
export function AgentContextScreen({ viewport }: { viewport: Viewport }) {
  return (
    <Composing
      viewport={viewport}
      drawing={{
        screen: contextPath,
        selected: "action",
        context: { context: "element" },
      }}
    />
  );
}

/** The hero, an instance of the Hero component, which Cal selected. */
export function AgentContextInstanceScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <Composing
      viewport={viewport}
      drawing={{
        screen: contextPath + "/instance",
        selected: "hero",
        context: { context: "instance" },
      }}
    />
  );
}

/** No selection: the chip names the screen and its frame. */
export function AgentContextScreenOnlyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <Composing
      viewport={viewport}
      drawing={{
        screen: contextPath + "/screen",
        context: { context: "screen" },
      }}
    />
  );
}

/** The element's chip first, then the files that Cal attached. */
export function AgentContextFilesScreen({ viewport }: { viewport: Viewport }) {
  return (
    <Composing
      viewport={viewport}
      drawing={{
        screen: contextPath + "/files",
        selected: "action",
        context: { context: "element" },
        chips: files,
      }}
    />
  );
}

/** After Remove: no chip, so the message goes with no context. */
export function AgentContextRemovedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <Composing
      viewport={viewport}
      drawing={{ screen: contextPath + "/removed", selected: "action" }}
    />
  );
}

/** Claude's first steps on the sent message: it inspects the element first. */
const sentSteps = [
  { kind: "view", verb: "Inspected", target: "button.hero-action" },
  { kind: "read", verb: "Read", target: "src/screens/home.tsx" },
  { kind: "edit", verb: "Editing", target: "src/styles/hero.css" },
] as const satisfies WorkSteps;

/**
 * Cal's sent message with its context chip under it, while Claude works.
 * The selection stays, so the composer shows the chip again.
 */
function Sent({
  viewport,
  screen,
  look,
}: {
  viewport: Viewport;
  screen: string;
  look: ContextLook;
}) {
  const draw: ContextDraw = { context: "element", look };
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true, selected: "action" }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          after={
            <>
              <AgentPrompt who="You">{contextPrompt}</AgentPrompt>
              <SentChips
                files={[]}
                lead={<ContextChip draw={draw} removable={false} />}
              />
              <TurnReply text="I’ll round the corners of the Get started button." />
              <TurnWork steps={sentSteps} open />
              <TurnWorking time="18s" />
            </>
          }
          under={{
            kind: "composer",
            composer: { working: true, attachments: { context: draw } },
          }}
        />
      }
    />
  );
}

/** The sent message in the pill look. */
export function AgentContextSentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <Sent viewport={viewport} screen={contextPath + "/sent"} look="pill" />
  );
}

/** The element's chip with the attachment face, beside the files. */
export function AgentContextFaceScreen({ viewport }: { viewport: Viewport }) {
  return (
    <Composing
      viewport={viewport}
      drawing={{
        screen: contextFacePath,
        selected: "action",
        context: { context: "element", look: "face" },
        chips: files,
      }}
    />
  );
}

/** The sent message in the attachment-face look. */
export function AgentContextFaceSentScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <Sent viewport={viewport} screen={contextFacePath + "/sent"} look="face" />
  );
}
