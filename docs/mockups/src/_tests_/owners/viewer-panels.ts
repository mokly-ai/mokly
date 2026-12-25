import type { Owner } from "../app-regions";

/**
 * The Send feedback dialog, from its bar on: the panel's frame writes Close,
 * and the dialog writes every other word in one copy file, the way back of a
 * refused send included.
 */
const feedback = {
  region: "dialog",
  files: ["viewer/panels/feedback-copy.ts", "viewer/panel.tsx"],
} as const;

/**
 * The status of the cloud machine, with the words of the setup steps in the
 * stage's copy file. It holds no control, so its pages declare its sentences.
 */
const cloudMachine = {
  region: "cloud",
  files: ["viewer/cloud-copy.ts", "viewer/view-sandbox-copy.ts"],
} as const;

/** The operator's notice bar, whose text is the configuration answer's. */
const operatorNotice = {
  region: "notice",
  files: ["components/operator-notice.tsx"],
} as const;

export const viewerPanelOwners = {
  "app/viewer/menus/cloud-machine": cloudMachine,
  "app/viewer/menus/cloud-machine/starting": cloudMachine,
  "app/viewer/menus/cloud-machine/paused": cloudMachine,
  // The command palette draws each tab in its own file. The tabs, the
  // placeholders and the states of a search that matches nothing are
  // `palette-tabs.ts`'s, and every failed read's Try again is the shared
  // resource state's.
  "app/viewer/menus/command-palette": {
    region: "panel",
    files: [
      "viewer/panels/palette-tabs.ts",
      "viewer/panels/palette-all.tsx",
      "components/resource-state.tsx",
    ],
  },
  "app/viewer/menus/command-palette/search": {
    region: "panel",
    files: [
      "viewer/panels/palette-all.tsx",
      "viewer/panels/palette-actions.tsx",
    ],
  },
  "app/viewer/menus/command-palette/branches": {
    region: "panel",
    files: ["viewer/panels/switcher.tsx", "components/resource-state.tsx"],
  },
  "app/viewer/menus/command-palette/history": {
    region: "panel",
    files: ["viewer/panels/history.tsx", "components/resource-state.tsx"],
  },
  "app/viewer/menus/command-palette/screens": {
    region: "panel",
    files: [
      "viewer/panels/palette-screens.tsx",
      "viewer/panels/palette-tabs.ts",
    ],
  },
  "app/viewer/menus/command-palette/screens/search": {
    region: "panel",
    files: ["viewer/panels/palette-screens.tsx"],
  },
  "app/viewer/menus/command-palette/actions": {
    region: "panel",
    files: ["viewer/panels/palette-tabs.ts"],
  },
  "app/viewer/menus/send-feedback": feedback,
  "app/viewer/menus/send-feedback/blank": feedback,
  "app/viewer/menus/send-feedback/refused": feedback,
  "app/viewer/menus/send-feedback/sending": feedback,
  "app/viewer/menus/send-feedback/limit": feedback,
  "app/viewer/menus/send-feedback/drop": feedback,
  // A project with nothing observed yet draws no rows and offers no retry, so
  // the panel alone answers for it.
  "app/viewer/menus/switcher/no-branches": {
    region: "panel",
    files: ["viewer/panels/switcher.tsx"],
  },
  // The open publication is older than History's page, so the panel pins its
  // row first; the rows and the pinned row are History's own.
  "app/viewer/menus/history/older": {
    region: "panel",
    files: ["viewer/panels/history.tsx", "viewer/panels/history-read.ts"],
  },
  // What the bar calls the reader is the slot bar's, which no screen owns; the
  // stage this page answers for holds the catalogue, so its region is blank.
  // The bar is this page's whole subject: what the cloud calls a reader who
  // has not set a name. `slots.tsx` computes the values, `chrome.tsx` joins the
  // workspace and project and draws the control, and the stage below it
  // holds the catalogue.
  "app/viewer/branch/account": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
  // The bar for a reader who is not signed in, with Sign in in the avatar's
  // place and More open on a narrow bar and on a phone.
  "app/viewer/branch/signed-out": {
    region: "bar",
    files: [
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
      "viewer/account-menu.tsx",
    ],
  },
  // The account menu and the compact More menu with its account rows, over
  // the bar that opens them. The Theme choice is the menus' one control that
  // the comparison reads, and `viewer/account-menu.tsx` writes it; the bar's
  // controls are the slot bar's.
  "app/viewer/menus/account-menu": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
      "viewer/account-menu.tsx",
    ],
  },
  // The settings dialog over the viewer, on the Members pane that its rail
  // opens, which the pane's list draws: its heading and Invite. The rows
  // draw no control with a text label, so they credit nothing here. Nothing
  // on it has failed to load and no write has been refused, so neither shared
  // answer is drawn here.
  "app/viewer/branch/settings": {
    region: "pane",
    files: ["settings/panes/members-pane.tsx"],
  },
  // The key sheet over the viewer. The package draws the sheet, and the
  // application writes only the labels of its own keys, which its host keys
  // module holds.
  "app/viewer/branch/keys": {
    region: "panel",
    files: ["viewer/host-keys.ts"],
  },
  // The bar in the Mac app is this page's whole subject: the cloud's slot
  // content starts after the window buttons. The same sources draw every
  // control on it as on the bar above.
  "app/viewer/branch/mac-app": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
  // A failed attempt is named by the classification Mokly kept, which is read
  // and worded in `failure.ts`; the card around it is the stage's own.
  "app/viewer/branch/failed": {
    region: "stage",
    files: ["viewer/stage.tsx", "viewer/failure.ts"],
  },
  "app/viewer/branch/version": {
    region: "stage",
    files: ["viewer/version-failure.tsx"],
  },
  // The route's project read draws the cloud frame over the stage's waiting
  // card: the viewer route names the read and passes the project route its
  // wait. The frame's heading names the read, ahead of the stage, whose card
  // holds only placeholders, so a declared sentence below compares the name.
  "app/viewer/loading/project": {
    region: "stage",
    files: ["screens/app/viewer-route.tsx"],
  },
  // The stage's other waits are chosen and named in `stage-view.tsx`, which
  // hands each one to the waiting card `stage-card.tsx` draws. While a
  // publication's address is read, `screens/viewer/slots.tsx` draws the
  // reference trigger's placeholder from `viewer/chrome-wait.tsx`; it has no
  // label to compare, so `viewer-reference-wait.test.ts` holds the bar.
  "app/viewer/loading/publication": {
    region: "stage",
    files: ["viewer/stage-view.tsx"],
  },
  "app/viewer/branch/plan-loading": {
    region: "stage",
    files: ["viewer/stage-view.tsx"],
  },
  "app/viewer/branch/uploading": {
    region: "stage",
    files: ["viewer/stage-view.tsx"],
  },
  "app/viewer/branch/catalogue": {
    region: "stage",
    files: ["viewer/stage.tsx", "viewer/stage-view.tsx"],
  },
  // Likewise the offer a newer publication produces: the chrome writes it, and
  // it appears beside the publication the reader is already on.
  // The operator's notice: the bar over the viewer writes its own words, and
  // the text is the configuration answer's.
  "app/viewer/branch/notice": operatorNotice,
  "app/viewer/branch/notice/blue": operatorNotice,
  "app/viewer/branch/notice/green": operatorNotice,
  "app/viewer/branch/notice/amber": operatorNotice,
  // The red notice has no Close, so the application writes no word in its bar.
  // The viewer's bar beneath it, which the notice pushes down, is compared.
  "app/viewer/branch/notice/red": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
  "app/viewer/branch/latest": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
  // The bar with the pointer on History.
  "app/viewer/branch/history-hint": {
    region: "bar",
    files: [
      "viewer/chrome.tsx",
      "screens/viewer/slots.tsx",
      "screens/viewer/more-menu.tsx",
    ],
  },
  "app/viewer/pull-request": {
    region: "stage",
    files: [
      "viewer/stage.tsx",
      "viewer/stage-view.tsx",
      "viewer/view-sandbox-copy.ts",
    ],
  },
  // The card a closed or merged pull request's alias shows: a title that names
  // how it closed, and the switcher.
  "app/viewer/pull-request/closed": {
    region: "stage",
    files: ["viewer/stage.tsx"],
  },
  "app/viewer/pull-request/closed/merged": {
    region: "stage",
    files: ["viewer/stage.tsx"],
  },
  // The card a fork's alias shows: the fact as its title and what the reader
  // can do as its line, which `fork-card.tsx` writes, and the switcher
  // `stage.tsx` already writes.
  "app/viewer/pull-request/fork": {
    region: "stage",
    files: ["viewer/fork-card.tsx", "viewer/stage.tsx"],
  },
  // A plan-refused pull request with nothing published shows the Team card a
  // branch shows, so the stage's own card and the shared Upgrade answer for
  // it, exactly as for `app/viewer/branch/plan` and `plan-reader`.
  "app/viewer/pull-request/plan": {
    region: "stage",
    files: ["viewer/stage.tsx", "components/checkout-upgrade.tsx"],
  },
  "app/viewer/pull-request/plan/reader": {
    region: "stage",
    files: ["viewer/stage.tsx"],
  },
  // The four panels the viewer's slots open arrived with Milestone 13, which
  // is what this table's liveness property was waiting for. Each delegates its
  // failed-load retry to the shared resource state, so both are answerable.
  "app/viewer/menus/projects": {
    region: "panel",
    files: ["viewer/panels/projects.tsx", "components/resource-state.tsx"],
  },
  // The search matches no project, so the panel draws its own state over its
  // footer and offers no retry.
  "app/viewer/menus/projects/no-match": {
    region: "panel",
    files: ["viewer/panels/projects.tsx"],
  },
  "app/viewer/menus/switcher": {
    region: "panel",
    files: ["viewer/panels/switcher.tsx", "components/resource-state.tsx"],
  },
  "app/viewer/menus/history": {
    region: "panel",
    files: ["viewer/panels/history.tsx", "components/resource-state.tsx"],
  },
  "app/viewer/menus/share": {
    region: "panel",
    files: [
      "viewer/panels/share.tsx",
      "viewer/panels/share-link.tsx",
      "components/resource-state.tsx",
    ],
  },
  // The panel with nothing to compare draws only the link it can still offer,
  // so the link's own module answers for it: no load of its own fails on
  // this page.
  "app/viewer/menus/share/catalogue": {
    region: "panel",
    files: ["viewer/panels/share-link.tsx"],
  },
} as const satisfies Record<string, Owner>;
