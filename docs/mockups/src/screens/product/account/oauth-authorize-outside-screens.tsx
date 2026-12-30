import type { Viewport } from "@mokly/mokly";

import { outsideApps } from "../../../fixtures/api-keys";

import {
  folder,
  localPath,
  OutsidePage,
  outsidePath,
} from "./oauth-authorize-outside";

/** Capy, which Mokly has not checked, waiting for the reader's answer. */
export function OAuthAuthorizeOutsideScreen(_props: { viewport: Viewport }) {
  return (
    <OutsidePage app={outsideApps.capy} id={outsidePath} state="default" />
  );
}

/** Allow at work for Capy, busy on its own control. */
export function OAuthAuthorizeOutsideLoadingScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={outsidePath + "/loading"}
      state="loading"
    />
  );
}

/** Allow refused for Capy, reported beside the control that sent it. */
export function OAuthAuthorizeOutsideErrorScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={outsidePath + "/error"}
      state="error"
    />
  );
}

/** Claude, which Mokly has checked, so its name stands in the title alone. */
export function OAuthAuthorizeOutsideVerifiedScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.claude}
      id={outsidePath + "/verified"}
      state="default"
    />
  );
}

/**
 * Cursor, an app on the reader's computer, which is never checked. Its
 * redirect is the custom scheme `cursor://`, which opens the app.
 */
export function OAuthAuthorizeOutsideLocalScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage app={outsideApps.cursor} id={localPath} state="default" />
  );
}

/** The page that the browser keeps once Allow has opened Cursor. */
export function OAuthAuthorizeOutsideLocalDoneScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.cursor}
      id={localPath + "/done"}
      state="done"
    />
  );
}

/** The page while the session read runs, before the server names the app. */
export function OAuthAuthorizeOutsideSessionLoadingScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={folder + "/outside-session-loading"}
      state="session-loading"
    />
  );
}

/** The read of the app failed for a moment: its reference and Try again. */
export function OAuthAuthorizeOutsideUnreadableScreen(_props: {
  viewport: Viewport;
}) {
  return (
    <OutsidePage
      app={outsideApps.capy}
      id={folder + "/outside-unreadable"}
      state="unreadable"
    />
  );
}
