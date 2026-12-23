# Agent Sessions: Context

Status: Not built yet. The private plan Agent selection context (`plans/agent-selection-context.md` of `mokly-ai/mokly-cloud`) builds this page: the names of the stage in Milestone 4 (`plans/agent-selection-context.md#milestone-4-the-selected-element-in-the-viewer-api`), the tools in Milestone 5 (`plans/agent-selection-context.md#milestone-5-mokly-mcp-tools`), the `context` of the routes and of the `message` event in Milestone 6 (`plans/agent-selection-context.md#milestone-6-public-api-contract`) and Milestone 8 (`plans/agent-selection-context.md#milestone-8-context-storage-and-app-notes`), the delivery in Milestone 8, and the chips in Milestone 10 (`plans/agent-selection-context.md#milestone-10-the-chip-in-the-app`).

This is the context sub-contract of [Agent sessions](./agent-sessions.md).
The context of a message is what the starter looked at when they sent it: the
branch and the frame that the stage showed, and the part of that frame that
the starter selected on the canvas. This page owns the context chip of the
composer and of the log, the `context` of the message bodies and of the
`message` event, its checks, and its delivery to the agent.
[Agent sessions: routes](./agent-sessions-routes.md) owns the starts and the
message route.
[Agent sessions: attachments](./agent-sessions-attachments.md) owns the other
chips of the same row.

## Scope

- A message can carry one context. A message without one is a message as
  before.
- Decision: a context with each message, given to the agent as a note beside
  the message. Not chosen: a tool that reads the member's view
  live, because the view at the call can differ from the view at the send; a
  pick that the member makes for each message, because "fix this" then needs
  an extra step; the context as an attachment, because a send then waits for
  an upload. Left out: the context in the message text, because every reader
  would read it as the member's own words.
- Decision: the member sees and can remove the context, and every reader of
  the log sees it, rather than a silent context, because the
  member then sees what goes to the agent.

## The Context

```ts
interface AgentMessageContext {
  /** The branch that the stage showed, such as the start branch. */
  branch: string;
  /** The frame, named as the viewer's `FrameRef` names it. */
  frame: {
    screenPath: string;
    stepIndex?: number;
    viewport?: "mobile" | "desktop";
    colorScheme: "light" | "dark";
  };
  /** The title of the frame's entry, such as "Home". */
  screenTitle: string;
  selection: ContextSelection | null;
}
type ContextSelection =
  | { kind: "instance"; key: string; component: ContextComponent }
  | {
      kind: "element";
      element: ElementRef;
      /** The component of the instance region that holds the element. */
      component: ContextComponent | null;
    };
interface ContextComponent {
  /** The entry path of the registered component. */
  path: string;
  title: string;
}
```

- The frame is the frame of the starter's canvas selection. Without a
  selection, it is the frame under the centre of the stage, which the
  viewer's [stage view](../mokly-viewer-presence.md#stage-view) gives.
- `selection` is the starter's
  [stage selection](../mokly-viewer-presence.md#stage-selection) in that
  frame: a selected instance, or a selected element with its
  [`ElementRef`](../mokly-element-references.md#element-reference). A
  selected frame alone gives null.
- The titles come from the names that the viewer reports with the stage
  selection and the stage view. Reason: every reader of the log then reads the
  same names, also after a later build renames the entry.
- Decision: the element's `ElementRef`, rather than the instance alone
  , because the agent otherwise searches the component's source
  for "this button".

## The Composer

These rules hold for the composer of the Agent tab and for the field of the
[New branch dialog](./viewer-chrome-new-branch.md).

- While the stage shows a frame, the composer shows the chip of the context
  first in its row of chips, before the attachments. The row is the list
  named "Attachments" of
  [The Composer](./agent-sessions-attachments.md#the-composer).
- While the stage shows no frame, such as on a page of the catalogue with no
  section, the composer shows no chip, and the message has no context.
- The chip names the most specific part of the context, with its place:

  | Selection | Name                | Place                |
  | --------- | ------------------- | -------------------- |
  | Element   | The element's label | "in {screenTitle}"   |
  | Instance  | `component.title`   | "in {screenTitle}"   |
  | None      | `screenTitle`       | "{Frame} · {Scheme}" |

- The element's label is its tag, then `#` and its `id` when it has one,
  else `.` and the first name of its `class` when it has one, such as
  `button.hero-action`.
- `{Frame}` is Desktop, Mobile or Reading, and `{Scheme}` is Light or Dark.
- The chip gives the glyph of what it names, an element, a component or a
  screen, then the name, then the place. It ends with Remove, named
  "Remove {name}". A press on the chip opens nothing.
- The chip follows the stage. A new selection, or a frame of another entry,
  changes the chip at once.
- Remove leaves the context out of the next message only. A new selection on
  the canvas, or a frame of another entry, brings the chip back. Reason: a
  removed chip then does not stick to a later message without a sign.
- A send gives the context of the chip that the composer shows. After the
  send, the chip stays, because the stage still shows the same context. When
  the API refuses the send, Try again sends the same context again.
- The New branch dialog sends the context of the stage under it, also when
  its Start from list names another branch. Reason: the first message names
  the screen that the member read.
- A message that steers a running turn takes a context too.

## Context Of A Message

- Both starts and the message route take an optional `context`, an
  `AgentMessageContext`, or null. A missing `context` is null.
- The API refuses with `validation-failed` a `context` that breaks one of
  these rules:
  - Each object has the fields of its type and no other field.
  - `branch` follows the
    [branch name rule](./agent-sessions-routes.md) of the starts.
  - Each text holds 1 to 1,024 UTF-8 bytes with no control characters. An
    `id` or a `className` of an `ElementRef` can also be null.
  - `stepIndex` and each index of `path` are integers from 0 to 1,000,000.
    `path` holds 1 to 1,000 indexes. `text` is an integer from 0 to
    4,294,967,295. `copy` is an integer from 0 to 1,000,000.
  - Each instance `key`, and the `key` of an instance or slot owner, is 64
    lowercase hexadecimal characters.
  - The scope of an `ElementRef`, its `screenPath`, `stepIndex`, `viewport`
    and `colorScheme`, equals the `frame`.
- The API does not check that the branch, the entry, the instance or the
  element exists. Reason: the agent gets the context as the member saw it,
  and a later build can change each part.
- The 16 KiB body limit of the message routes is the only size rule of the
  body.
- Decision: one refusal, `validation-failed`, rather than a message without
  its context, because a message without its context can ask the agent about
  the wrong part. A reason of its own was rejected, because only a broken
  client sends such a context.
- The `message` event gives `context`, as the request gave it, or null. A
  message from before contexts gives null. Reason: an old client reads only
  the fields that it knows.
- The context is stored with its message, so a Try again of
  [Ends Of A Turn](./agent-sessions-turns.md#ends-of-a-turn) sends the same
  context again. The [session title](./agent-sessions-names-and-tabs.md#session-titles)
  comes from the text only.

## Delivery To The Agent

- Mokly gives the agent each context as a note beside its message, not as
  text of the message. A message that starts a turn gives its note with the
  turn. A message that steers a running turn gives its note just before the
  message. Agent sessions: runtime
  (`docs/protocol/cloud/agent-sessions-runtime.md#context-notes`) gives the
  text of the note.
- The note names the branch that the stage showed, and also the agent branch
  when the two differ, such as for the first message of a new branch.
- The note names the entry path, its title, the step, the viewport and the
  colour scheme of the frame, and the selection: the instance key with the
  component's path and title, or the `ElementRef` with the holding
  component.
- The note names the tools of the
  [Mokly MCP server](../mokly-mcp-entries.md) that give more detail:
  `entry_details` for the entry and its components, and `describe_element`
  for the element.
- Decision: two read-only tools, rather than one tool or none,
  because the note alone cannot give the computed styles of the element or
  the props of its component.
- A message without a context gives no note.

## The Log

- Under each message with a context, every reader of the log sees the chip of
  that context first, before the attachment chips of
  [The Log](./agent-sessions-attachments.md#the-log). The chip has the name
  and the place of [The Composer](#the-composer), and no Remove.
- A press on the chip of the log opens nothing.
- A message that a Stop dropped keeps its chip.
- Decision: the compact chip of a glyph, the name and the place, rather than the face of an attachment chip, because the context is not
  a file and takes less room.
