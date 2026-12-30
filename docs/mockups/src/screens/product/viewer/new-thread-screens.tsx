import type { Viewport } from "@mokly/mokly";

import { bunThread, newThreadPath } from "../../../fixtures/threads";

import { NewThreadBox } from "./new-thread-box";

/**
 * The drawings of the New thread box: with a title and a message, with a
 * title alone, with a message alone, with the list of start branches open,
 * while its write runs, and with each answer that stops or refuses the thread
 * or its first message. Each is one screen component that renders in both
 * viewports.
 */

/** The box with its title and a first message. */
export function NewThreadScreen({ viewport }: { viewport: Viewport }) {
  return <NewThreadBox viewport={viewport} screen={newThreadPath} />;
}

/** A title alone: the thread starts with no turn. */
export function NewThreadTitleScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/title"}
      message=""
    />
  );
}

/** A message alone: Claude names the thread. */
export function NewThreadMessageScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/message"}
      title=""
    />
  );
}

/** The list of start branches, open from the foot. */
export function NewThreadStartFromScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/start-from"}
      list="open"
    />
  );
}

/** The same list while the read of Cal's search runs. */
export function NewThreadReadingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/branches"}
      list="reading"
    />
  );
}

/** The same list after its read failed, with its one row, Try again. */
export function NewThreadUnreadScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/branches/failed"}
      list="failed"
    />
  );
}

/** The write runs. */
export function NewThreadCreatingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/creating"}
      state="creating"
    />
  );
}

/** The box as it opens, with nothing typed. */
export function NewThreadBlankScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/blank"}
      state="blank"
      title=""
      message=""
    />
  );
}

/** GitHub refused the new branch. */
export function NewThreadFailedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/failed"}
      state="failed"
    />
  );
}

/** The start branch that Cal picked is gone from GitHub. */
export function NewThreadNoStartScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/failed/no-start-branch"}
      state="no-start"
      from={bunThread.branch}
    />
  );
}

/** The operator pauses agent messages: the title alone creates the thread. */
export function NewThreadPausedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/paused"}
      state="paused"
      message=""
    />
  );
}

/** No login can run a turn: the title alone still creates the thread. */
export function NewThreadNoLoginScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/paused/no-login"}
      state="no-login"
      message=""
    />
  );
}

/** Two branches run turns, so the first message waits for one to end. */
export function NewThreadLimitScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/failed/limit"}
      state="limit"
    />
  );
}

/** No session minutes are left: the title alone still creates the thread. */
export function NewThreadSpentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/failed/spent"}
      state="spent"
      message=""
    />
  );
}

/** Mokly cannot use the reader's GitHub token. */
export function NewThreadSignInScreen({ viewport }: { viewport: Viewport }) {
  return (
    <NewThreadBox
      viewport={viewport}
      screen={newThreadPath + "/failed/sign-in"}
      state="sign-in"
    />
  );
}
