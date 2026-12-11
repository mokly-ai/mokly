import { useEffect, useRef } from "react";
import type { View } from "react-native";

import type { ApiKeyCreated } from "../../api/types";
import { Action } from "../../components/action";
import { useClipboardCopy } from "../../components/clipboard";
import { writeFailure } from "../../components/write-failure";

/**
 * The one render of a new key's secret, and the only chance to take it, in
 * the modal that made the key. A clipboard the browser refused was never a
 * request Mokly answered, so there is no reference to disclose, and the
 * control keeps its own label: there is nothing to send again. Focus moves to
 * the copy control as the secret appears, because the control that made the
 * key is gone and the secret is the reader's next step. Only Done closes it.
 */
export function KeyReveal({
  created,
  onDone,
}: {
  created: ApiKeyCreated;
  onDone: () => void;
}) {
  const { copied, copy } = useClipboardCopy(created.secret);
  const copyRef = useRef<View>(null);
  useEffect(() => {
    copyRef.current?.focus();
  }, []);
  return (
    <>
      <div className="fo-note">
        <div className="fo-note-head">
          <span className="fo-note-title">{created.key.name}</span>
        </div>
        <code className="fo-secret">{created.secret}</code>
        {writeFailure(
          copied === false
            ? "Copying didn’t work here. Select the key above and copy it."
            : undefined,
          undefined,
          <div>
            <Action
              label={copied === true ? "Copied" : "Copy key"}
              tone="primary"
              size="md"
              buttonRef={copyRef}
              onPress={copy}
              testID="copy-key"
            />
          </div>,
        )}
      </div>
      <div className="fo-panel-foot">
        <Action
          label="Done"
          tone="quiet"
          size="md"
          onPress={onDone}
          testID="key-done"
        />
      </div>
    </>
  );
}
