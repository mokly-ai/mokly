import { useCallback, useState } from "react";

import { loginKindLabels } from "../../api/labels";
import type { AgentLoginKind } from "../../api/types";
import { Action } from "../../components/action";
import { Choice } from "../../components/controls";
import { formFailure } from "../../components/form-failure";
import { SettingsModal } from "../modal";
import { useWrite } from "../write";

import { fieldOwners, filled, KindForm, nothingPasted } from "./agents-forms";
import type { PastedLogins } from "./agents-forms";

/**
 * Connect Claude: the kinds of login that the pane offers, and the form of the
 * chosen kind, which the modal's own Connect sends. Replace opens the same
 * modal on the kind of the stored login, because a replace stores a new login
 * the way a first connect does.
 *
 * What the reader pastes belongs to the modal, so Cancel, Escape and a press
 * outside discard it. While Connect's write runs, the modal holds still: the
 * kinds, the fields and Cancel wait disabled, and neither Escape nor a press
 * outside drops the write already sent. After a refusal, each value stays in
 * its field. A refusal belongs to the form that sent it, so choosing another
 * kind forgets it.
 */
export function ConnectLogin<K extends AgentLoginKind>({
  kinds,
  start,
  whose,
  send,
  onClose,
  onConnected,
}: {
  /** The kinds the pane offers, in the order the switch offers them. */
  kinds: readonly [K, ...K[]];
  /** The kind the modal opens on. */
  start: K;
  /** Whose account an API key belongs to: "your", or the workspace's. */
  whose: string;
  send: (kind: K, pasted: PastedLogins) => Promise<unknown>;
  onClose: () => void;
  onConnected: () => void;
}) {
  const [kind, setKind] = useState<K>(start);
  const [pasted, setPasted] = useState<PastedLogins>(nothingPasted);
  // The form the modal opens on takes the focus, so the reader can paste at
  // once; a form chosen afterwards leaves the focus on the switch.
  const [chosen, setChosen] = useState(false);
  const connection = useWrite(
    useCallback(() => {
      onClose();
      onConnected();
    }, [onClose, onConnected]),
    filled(kind, pasted),
  );
  const failure = formFailure(connection, fieldOwners[kind]);
  return (
    <SettingsModal
      title="Connect Claude"
      onClose={onClose}
      dismissible={!connection.working}
      actions={
        <Action
          label="Cancel"
          tone="quiet"
          size="sm"
          disabled={connection.working}
          onPress={onClose}
          testID="cancel-connect-agent-login"
        />
      }
      testID="connect-agent-login-modal"
    >
      <div className="fo-form">
        <Choice
          label="Connect with"
          value={kind}
          options={kinds.map((value) => ({
            label: loginKindLabels[value],
            value,
          }))}
          onChange={(next) => {
            const picked = kinds.find((value) => value === next);
            if (picked === undefined || picked === kind) return;
            connection.clearError();
            setChosen(true);
            setKind(picked);
          }}
          disabled={connection.working}
        />
        <KindForm
          kind={kind}
          whose={whose}
          pasted={pasted}
          onPaste={setPasted}
          disabled={connection.working}
          error={failure.on}
          autoFocus={!chosen}
        />
        {failure.around(
          <div>
            <Action
              label={failure.label("Connect", "Connecting…")}
              tone="primary"
              size="md"
              write={connection}
              operation="Connecting Claude"
              onPress={() => void connection.run(() => send(kind, pasted))}
              testID="connect-agent-login"
            />
          </div>,
        )}
      </div>
    </SettingsModal>
  );
}
