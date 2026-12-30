import type { ReactNode } from "react";

import type { ButtonIcon } from "../../../components/button";
import { WriteFailure } from "../../../entries/status/write-failure.mockup";
import { clients, cliScopes } from "../../../fixtures/api-keys";
import { causes, failureReference } from "../../../fixtures/product-states";
import type { Scope } from "../../../fixtures/scopes";
import { accessLines, scopes } from "../../../fixtures/scopes";
import { Action, Facts } from "../page-parts";

/**
 * The four states, the desktop app's page once Allow has handed it the code,
 * and the page while the session read runs.
 */
export type AuthorizeState =
  "default" | "empty" | "loading" | "error" | "done" | "session-loading";

/**
 * What the page says for one known client, and where its answers go. Allow
 * and Cancel send the code or the refusal to the client's redirect. The CLI's
 * redirect is its loopback listener, which answers with a page of its own that
 * the catalogue does not draw, so the CLI's controls lead to no drawing. The
 * desktop app's redirect opens the app, so its two controls leave the browser
 * and carry the external glyph: Allow leads to the page that the browser
 * keeps, and Cancel to the window's entry, where the app returns.
 */
export type Client = {
  path: string;
  name: string;
  scopes: readonly Scope[];
  /** What screen readers hear while Allow runs. */
  allowing: string;
  /** The glyph of a control that hands the answer to the client. */
  glyph?: ButtonIcon;
  /** Where Allow leads in the catalogue, when the catalogue draws it. */
  allowed?: string;
  /** Where Cancel leads in the catalogue, when the catalogue draws it. */
  cancelled?: string;
};

export const cli: Client = {
  path: "app/account/oauth-authorize",
  name: clients.cli,
  scopes: cliScopes,
  allowing: "Allowing the " + clients.cli,
};

export const desktop: Client = {
  path: "app/account/oauth-authorize/desktop",
  name: clients.desktop,
  scopes,
  allowing: "Allowing the " + clients.desktop,
  glyph: "external",
  allowed: "app/account/oauth-authorize/desktop/done",
  cancelled: "app/account/sign-in/desktop",
};

/**
 * What the client asks for, area by area: a fact that the server knows. The
 * device label that a client sends is a name it chose and proves nothing, so
 * only Signed-in apps shows it.
 */
export function Request({ client }: { client: Client }) {
  return <Facts ruled rows={[accessFact(client.scopes)]} />;
}

/** The Access fact: one line for each area that the scopes reach. */
export function accessFact(
  held: readonly Scope[],
): readonly [string, ReactNode] {
  return [
    "Access",
    <ul className="fo-access-list" key="access">
      {accessLines(held).map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>,
  ];
}

/** The glyph props of a control that hands the answer to this client. */
function handOff(client: Client) {
  return client.glyph ? { icon: client.glyph } : {};
}

/**
 * Allow in each state that draws it. It issues the code only when pressed.
 * While the request runs, it keeps its place, busy with its working word, and
 * refuses a second press; a refused request makes it the way to try again.
 * While the session read runs, its label is known, so it draws itself,
 * disabled.
 */
export function Allow({
  client,
  state,
}: {
  client: Client;
  state: AuthorizeState;
}) {
  const allow =
    state === "loading" ? (
      <Action
        label="Allowing…"
        tone="primary"
        block
        busy={client.allowing}
        {...handOff(client)}
      />
    ) : (
      <Action
        label={state === "error" ? "Try again" : "Allow"}
        to={state === "default" ? client.allowed : undefined}
        tone="primary"
        block
        disabled={state === "session-loading"}
        {...handOff(client)}
      />
    );
  return state === "error" ? (
    <WriteFailure
      moklyInstance="oauth-authorize-failure"
      cause={causes.busy}
      reference={failureReference}
      control={allow}
    />
  ) : (
    allow
  );
}

/**
 * Cancel sends the refusal to the client's redirect as `access_denied`, so a
 * waiting CLI stops at once and can say why. It is quiet, because it answers
 * the page's question without being the answer the page asks for. While the
 * session read runs, its label is known, so it draws itself, disabled.
 */
export function Cancel({
  client,
  state,
}: {
  client: Client;
  state: AuthorizeState;
}) {
  const waits = state === "session-loading";
  return (
    <Action
      label="Cancel"
      to={waits ? undefined : client.cancelled}
      tone="quiet"
      block
      disabled={waits}
      {...handOff(client)}
    />
  );
}
