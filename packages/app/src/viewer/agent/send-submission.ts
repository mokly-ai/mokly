import type { ModelChoice } from "./model";
import { draftKey } from "./row-tabs";
import { movedText, withoutChoice } from "./tab-choices";
import type { BranchTab } from "./use-agent-tab";

/**
 * What one send carries, which it takes out of its place's composer at Send,
 * so that the answer changes only what the send carried. The reader's text
 * and picks after Send stay theirs: a model pick while the send waits moves
 * none of the sent text, and a refusal puts the sent text back in front of
 * any newer text.
 */
export interface Submission {
  /** The key of the place that sent it. */
  key: string;
  /** The message, which the place's field gave up at Send. */
  text: string;
  /** The model choice that the send carries, or none without the model list. */
  choice: ModelChoice | undefined;
}

/** A change of the branch's tab state by one step of a send. */
export type SendStep = (tab: BranchTab) => Partial<BranchTab>;

/**
 * Send: the place's text and its picked choice go with the send, so its field
 * empties, and the place shows the send's choice until the reader picks
 * another.
 */
export function submitted(submission: Submission): SendStep {
  return (tab) => ({
    texts: { ...tab.texts, [submission.key]: "" },
    choices: withoutChoice(tab.choices, submission.key),
    sending: submission,
    sentKey: submission.key,
    again: undefined,
  });
}

/**
 * A refused or failed send: its text goes back in front of any text that
 * came after Send, on a new line, with the choice that it carried.
 */
export function refused(submission: Submission): SendStep {
  const { key, text, choice } = submission;
  return (tab) => ({
    texts: { ...tab.texts, [key]: movedText(text, tab.texts[key] ?? "") },
    choices:
      choice === undefined
        ? withoutChoice(tab.choices, key)
        : { ...tab.choices, [key]: choice },
    sending: undefined,
  });
}

/**
 * A session took the message: the session keeps the choice that it carried,
 * unless the reader picked another while it went.
 */
export function delivered(submission: Submission): SendStep {
  const { key, choice } = submission;
  return (tab) => ({
    choices:
      tab.choices[key] !== undefined || choice === undefined
        ? tab.choices
        : { ...tab.choices, [key]: choice },
    sending: undefined,
  });
}

/**
 * The draft's session started. The tab shows the new session, unless the
 * draft got text or a pick after Send, such as a move from a session's
 * composer: then the draft stays open and shown, with that text and pick.
 * Otherwise a later draft starts again at the default choice.
 */
export function started(sessionId: string): SendStep {
  return (tab) => {
    const changed =
      (tab.texts[draftKey] ?? "") !== "" || tab.choices[draftKey] !== undefined;
    return {
      choice: changed
        ? { selected: draftKey, draft: true }
        : { selected: sessionId, draft: false },
      sending: undefined,
    };
  };
}

/** A start of an agent branch, whose viewer the reader moves to. */
export const settled: SendStep = () => ({ sending: undefined });
