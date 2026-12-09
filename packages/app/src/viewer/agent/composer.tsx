import { ResponsiveMenu } from "@firna/ui/popover";
import { useMemo, useRef, useState } from "react";
import type { View } from "react-native";

import {
  AgentComposer,
  AgentModelFace,
  AgentPopoverStatus,
} from "@mokly/ui/agent-composer";
import type { AgentComposerFrame } from "@mokly/ui/agent-composer";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { MessageField } from "../../components/message-field";
import { PopoverSurface } from "../../components/popover-surface";
import type { Write } from "../../settings/write";

import { composerCopy } from "./copy";
import { choiceKey, modelChoices } from "./model";
import type { ModelChoice } from "./model";

/**
 * The composer of the Agent tab: the message field over its foot, with the
 * attach clip, the model menu, Stop while a turn runs, and Send. A message
 * during a turn steers it, so the field stays open while Claude works.
 */

/** The model menu: the chosen model and effort, and the choices it offers. */
function ModelMenu({
  choice,
  onChoose,
}: {
  choice: ModelChoice;
  onChoose: (choice: ModelChoice) => void;
}) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const label = composerCopy.model(choice.name, choice.effortName);
  const entries = useMemo(
    () =>
      modelChoices.map((offered) => ({
        id: choiceKey(offered),
        label: offered.name,
        secondary: offered.effortName,
        type: "item" as const,
        selected: choiceKey(offered) === choiceKey(choice),
        onPress: () => onChoose(offered),
      })),
    [choice, onChoose],
  );
  return (
    <>
      <Action
        label={label}
        tone="quiet"
        size="sm"
        singleLine
        hasPopup="menu"
        expanded={open}
        buttonRef={anchor}
        onPress={() => setOpen((current) => !current)}
        content={
          <AgentModelFace
            model={choice.name}
            effort={choice.effortName}
            chevron={<AgentIcon name="chevron" size={12} />}
          />
        }
      />
      <ResponsiveMenu
        label={label}
        anchorRef={anchor}
        open={open}
        onClose={() => setOpen(false)}
        entries={entries}
        align="start"
        minWidth={200}
        maxHeight={320}
      />
    </>
  );
}

/** What the composer sends and how it says so. */
export interface ComposerSend {
  write: Write;
  /** Send's name: Send, or Try again after a refusal that the same send can pass. */
  label: string;
  onSend: () => void;
}

export function Composer({
  value,
  onChange,
  running,
  send,
  stop,
  choice,
  onChoose,
  frame = "panel",
}: {
  value: string;
  onChange: (next: string) => void;
  /** Whether a turn of the session runs, which Stop and the field show. */
  running: boolean;
  send: ComposerSend;
  /** Stop's write while a turn runs. */
  stop: { write: Write; onStop: () => void } | undefined;
  choice: ModelChoice;
  onChoose: (choice: ModelChoice) => void;
  frame?: AgentComposerFrame;
}) {
  const [soon, setSoon] = useState(false);
  return (
    <AgentComposer
      frame={frame}
      field={
        <MessageField
          name={running ? composerCopy.steer : composerCopy.field}
          value={value}
          onChange={onChange}
          rows={2}
          disabled={send.write.working}
          testID="agent-message"
        />
      }
      attach={
        <Action
          label={composerCopy.attach}
          icon="attach"
          iconOnly
          tone="quiet"
          size="sm"
          expanded={soon}
          onPress={() => setSoon((current) => !current)}
        />
      }
      popover={
        soon && (
          <PopoverSurface>
            <AgentPopoverStatus>{composerCopy.attachSoon}</AgentPopoverStatus>
          </PopoverSurface>
        )
      }
      model={<ModelMenu choice={choice} onChoose={onChoose} />}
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
            disabled={value.trim().length === 0}
            onPress={send.onSend}
            testID="agent-send"
          />
        </>
      }
    />
  );
}
