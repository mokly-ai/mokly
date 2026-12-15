import { Action } from "../../components/action";
import { useClipboardCopy } from "../../components/clipboard";
import { StateMessage } from "../../components/page-parts";
import { writeFailure } from "../../components/write-failure";

import { AccountShell } from "./account-shell";

/** The code page's screen name, which both of its states draw. */
const screen = "account-oauth-code";

/**
 * The code and its one control. Copy code takes the code to the clipboard. A
 * browser that refuses leaves the code on screen and says how to copy it by
 * hand; nothing was sent, so there is no reference, and the control keeps
 * its label.
 */
function CodeToCopy({ code }: { code: string }) {
  const { copied, copy } = useClipboardCopy(code);
  return (
    <>
      <div className="fo-note">
        <code className="fo-secret mono-value">{code}</code>
      </div>
      <div className="fo-account-actions">
        {writeFailure(
          copied === false
            ? "Copying didn’t work here. Select the code above and copy it."
            : undefined,
          undefined,
          <Action
            label={copied === true ? "Copied" : "Copy code"}
            tone="primary"
            block
            onPress={copy}
            testID="copy-code"
          />,
        )}
      </div>
    </>
  );
}

/**
 * `/oauth/code`, where Allow sends a CLI that has no browser: the person who
 * allowed it reads the one-use code and pastes it into the terminal that waits
 * for it. The entry took the code off the address before the router started,
 * so no later address or history entry holds it. The page reads nothing, so
 * its header names nobody. An address without a code, an error return
 * included, shows the invalid state.
 */
export function OAuthCodeScreen({ code }: { code: string | undefined }) {
  if (code === undefined)
    return (
      <AccountShell
        screen={screen}
        title="This link isn’t valid"
        identity={{ kind: "none" }}
      >
        <StateMessage error>
          Run <code>mokly login</code> again.
        </StateMessage>
      </AccountShell>
    );
  return (
    <AccountShell
      screen={screen}
      title="Paste this code into your terminal"
      detail={
        <>
          Use it only where you ran <code>mokly login</code>.
        </>
      }
      identity={{ kind: "none" }}
    >
      <CodeToCopy code={code} />
    </AccountShell>
  );
}
