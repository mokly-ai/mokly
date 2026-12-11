import type { Viewport } from "@mokly/mokly";

import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { copyRefused, exampleCode } from "../../../fixtures/api-keys";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { Action, StateMessage } from "../page-parts";

import { AccountShell } from "./account-shell";

/** The page's own drawing, which each state names. */
const codePath = "product/account/oauth-code";

/**
 * The code page on the app origin, at `/oauth/code`, where Allow sends a CLI
 * that has no browser: the person who allowed it reads the one-use code and
 * pastes it into the terminal that waits for it, on another computer. The code
 * arrives in the address, so the page reads nothing, and the header names
 * nobody. Copy code takes the code to the clipboard; a browser that refuses
 * it leaves the code on screen and says how to copy it by hand, and nothing
 * was sent, so there is no reference and the control keeps its label. An
 * address without a code shows the invalid state.
 */
function OAuthCodePage({ state }: { state: ScreenState }) {
  const id = stateScreenPath(codePath, state);
  if (state === "empty")
    return (
      <AccountShell
        id={id}
        title="This link isn’t valid"
        identity={{ kind: "none" }}
      >
        <StateMessage error>
          Run <code>mokly login</code> again.
        </StateMessage>
      </AccountShell>
    );
  const copy = <Action label="Copy code" tone="primary" block />;
  return (
    <AccountShell
      id={id}
      title="Paste this code into your terminal"
      detail={
        <>
          Use it only where you ran <code>mokly login</code>.
        </>
      }
      identity={{ kind: "none" }}
    >
      <div className="fo-note">
        <code className="fo-secret mono-value">{exampleCode}</code>
      </div>
      <div className="fo-account-actions">
        {state === "error" ? (
          <WriteFailure
            moklyInstance="copy-code-failure"
            cause={copyRefused.code}
            control={copy}
          />
        ) : (
          copy
        )}
      </div>
    </AccountShell>
  );
}

export function OAuthCodeScreen(_props: { viewport: Viewport }) {
  return <OAuthCodePage state="default" />;
}

/** An address that carries no code. */
export function OAuthCodeEmptyScreen(_props: { viewport: Viewport }) {
  return <OAuthCodePage state="empty" />;
}

/** The page reads nothing, so it repeats its canonical drawing. */
export function OAuthCodeLoadingScreen(_props: { viewport: Viewport }) {
  return <OAuthCodePage state="loading" />;
}

/** The copy the browser refused, beside the control that asked for it. */
export function OAuthCodeErrorScreen(_props: { viewport: Viewport }) {
  return <OAuthCodePage state="error" />;
}
