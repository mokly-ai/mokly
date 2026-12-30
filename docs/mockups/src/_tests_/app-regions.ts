/**
 * The part of a page a screen's own component draws. A screen answers for one
 * region; the frames around it — the settings dialog's bar, the account canvas
 * — belong to somebody else, so a label drawn there is not this screen's to
 * match. Every region but one is the last on its page that holds a control, so
 * reading from its marker to the end of the document reads exactly it.
 *
 * `bar` is the exception, and the reason it is bounded below. The viewer's slot
 * bar is the *first* region on its page, so a marker-to-end read would sweep
 * the stage in with it; a page whose whole subject is the bar reads from the
 * bar's marker to the stage's instead. Those pages exist because the cloud
 * fills the bar's slots: what it calls a reader who has set no name, and the
 * offer it makes when a newer publication arrives, are drawings with nowhere
 * else to live.
 *
 * `agent` is the agents panel on the Agent tab of the viewer's right panel,
 * or of its sheet on a phone, from the start of the tab's content to the end
 * of the page.
 *
 * `notice` is the operator's notice, the first region of its page, from the
 * bar's marker to the viewer beneath it.
 *
 * `comments` is the Comments tab in the right panel's host slot, from its
 * start to the end of the page.
 *
 * `cloud` is the status of the cloud machine, in its popover and at the start
 * of More, to the hairline over More's own rows.
 *
 * `threads` is the Threads panel over the catalogue, or beside a stage with no
 * catalogue, from its start to the end of its section.
 *
 * `dialog` is a panel whose bar holds its own row in place of its title, the
 * New thread box, from the start of that bar to the end of the page: its
 * title stands there, which `panel` would leave out.
 */
export const regions = {
  bar: "fo-top-bar",
  stage: "fo-stage-canvas",
  panel: "fo-viewer-panel-body",
  dialog: "fo-viewer-panel-bar",
  pane: "fo-dialog-body",
  panelled: "fo-account-content",
  recovery: "fo-recovery-body",
  agent: "mbk-agent-tab",
  notice: "fo-operator-notice",
  comments: "fo-comments-tab",
  cloud: "fo-cloud-status",
  threads: "fo-threads",
} as const;

/** Where a region stops, for each region that is not the last on its page. */
export const regionEnds: Partial<Record<keyof typeof regions, string>> = {
  bar: "fo-stage-body",
  cloud: "fo-canvas-menu-rule",
  notice: "fo-viewer-screen",
  threads: "</section>",
};

/**
 * What every pane delegates: the retry a failed load offers, and the label a
 * control reads while its own write is working or refused. A pane names its
 * operation; these name the recovery, so both belong to every pane's answer.
 */
export const shared = ["components/resource-state.tsx", "settings/write.ts"];

/** One screen's answer: who draws it, or the path whose arrival will. */
export type Owner = { region: keyof typeof regions } & (
  | { files: readonly string[]; pending?: undefined }
  | { pending: string; files?: undefined }
);
