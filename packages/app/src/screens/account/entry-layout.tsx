import type { ReactElement, ReactNode } from "react";

import { Action } from "../../components/action";
import { AppLink } from "../../components/app-link";
import { Field } from "../../components/field";
import { Pending } from "../../components/page-parts";

import { AccountShell } from "./account-shell";
import type { ShellWait } from "./account-shell";
import { entryCopy } from "./entry-copy";
import type { EntryMode } from "./entry-copy";

/**
 * The panel that sign in and sign up draw, loaded or waiting: the title, the
 * GitHub action, the `or` rule, the Email field and the email action, sign
 * in's password section where it has one, then the line under the body that
 * switches to the other entry screen. Sign up while new accounts are closed
 * draws only its notice in the form's place. The screen passes its live
 * controls, and its wait passes their waiting forms.
 */
export function EntryLayout({
  mode,
  notice,
  github,
  email,
  submit,
  password,
  wait,
}: {
  mode: EntryMode;
  notice?: ReactNode;
  /** The form's parts, which a sign up that takes no new account leaves out. */
  github?: ReactNode;
  email?: ReactNode;
  submit?: ReactNode;
  password?: ReactNode;
  wait?: ShellWait;
}) {
  const text = entryCopy[mode];
  return (
    <AccountShell
      screen={"account-" + mode}
      title={text.title}
      documentTitle={text.documentTitle}
      identity={{ kind: "none" }}
      wait={wait}
      below={
        <p className="fo-account-switch">
          {text.switchCopy}
          <AppLink href={text.switchTo}>{text.switchLabel}</AppLink>
        </p>
      }
    >
      <div className="fo-account-form">
        {notice}
        {github}
        {github && email && (
          <div className="or-divider">
            <span>or</span>
          </div>
        )}
        {email}
        {submit}
        {password}
      </div>
    </AccountShell>
  );
}

/**
 * Sign in's panel with each control in its waiting form. No place of the
 * panel waits for an answer, so the operation is named for screen readers
 * only. It has no password section, because only the configuration answer
 * says whether there is one, and production has none.
 *
 * A render helper rather than a component, so sign in's own wait is the same
 * `EntryLayout` element as the panel that replaces it: the frame around the
 * panel, with its skip link and header, stays in place, and so does focus.
 */
export function signInWaitPanel(): ReactElement {
  return (
    <EntryLayout
      mode="sign-in"
      wait={(panel) => (
        <Pending label="Opening Mokly" labelMode="screen-reader-only">
          {panel(undefined)}
        </Pending>
      )}
      github={
        <Action
          label="Continue with GitHub"
          tone="secondary"
          icon="github"
          block
          disabled
        />
      }
      email={<Field label="Email" name="sign-in-email" type="email" waiting />}
      submit={
        <Action label="Continue with email" tone="primary" block disabled />
      }
    />
  );
}
