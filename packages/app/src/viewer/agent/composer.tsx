import type { Ref } from "react";
import type { TextInput } from "react-native";

import { AgentComposer } from "@mokly/ui/agent-composer";
import type { AgentComposerFrame } from "@mokly/ui/agent-composer";

import { Action } from "../../components/action";
import { MessageField, sendOnEnter } from "../../components/message-field";
import type { SessionAgent } from "../../data/agent-sessions";
import type { Write } from "../../settings/write";

import { ModelMenu, useAttachClip } from "./composer-parts";
import type { ModelMenuProps } from "./composer-parts";
import { composerCopy } from "./copy";

/**
 * The composer of the Agent tab: the message field over its foot, with the
 * attach clip, the model menu, Stop while a turn runs, and Send. A message
 * during a turn steers it, so the field stays open while the agent works.
 * The field names the session's agent.
 */

/** What the composer sends and how it says so. */
export interface ComposerSend {
  write: Write;
  /** Send's name: Send, or Try again after a refusal that the same send can pass. */
  label: string;
  onSend: () => void;
  /** Whether Send waits for something else than the message. */
  held?: boolean;
  /**
   * Whether Send, as Try again, repeats a refused send of a failed turn's
   * messages, which takes no text from the field.
   */
  repeats?: boolean;
}

export function Composer({
  agent,
  value,
  onChange,
  running,
  send,
  stop,
  menu,
  frame = "panel",
  field,
}: {
  /** The agent of the session, or of a draft's first message. */
  agent: SessionAgent;
  value: string;
  onChange: (next: string) => void;
  /** Whether a turn of the session runs, which Stop and the field show. */
  running: boolean;
  send: ComposerSend;
  /** Stop's write while a turn runs. */
  stop: { write: Write; onStop: () => void } | undefined;
  /** The model menu's reads, the place's choice and its picks. */
  menu: ModelMenuProps;
  frame?: AgentComposerFrame;
  /** The message field's handle, which the tab row's + focuses. */
  field?: Ref<TextInput>;
}) {
  const attach = useAttachClip();
  const refused =
    (value.trim().length === 0 && send.repeats !== true) || send.held === true;
  return (
    <AgentComposer
      frame={frame}
      field={
        <MessageField
          name={running ? composerCopy.steer[agent] : composerCopy.field[agent]}
          value={value}
          onChange={onChange}
          onSubmit={sendOnEnter(refused, send.write, send.onSend)}
          rows={2}
          disabled={send.write.working}
          field={field}
          testID="agent-message"
        />
      }
      attach={attach.clip}
      popover={attach.popover}
      model={<ModelMenu {...menu} />}
      end={
        <>
          {running &&
            stop &&
            stop.write.around(
              <Action
                label={stop.write.label(
                  composerCopy.stop,
                  composerCopy.stopping,
                )}
                icon="stop"
                tone="secondary"
                size="sm"
                write={stop.write}
                operation={composerCopy.stoppingHeard}
                onPress={stop.onStop}
              />,
            )}
          <Action
            label={send.label}
            icon="send"
            iconOnly
            tone="secondary"
            size="sm"
            write={send.write}
            operation={composerCopy.sendingHeard}
            disabled={refused}
            onPress={send.onSend}
            testID="agent-send"
          />
        </>
      }
    />
  );
}
