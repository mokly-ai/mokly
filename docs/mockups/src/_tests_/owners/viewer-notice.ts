import type { Owner } from "../app-regions";

/** The operator's notice bar, whose text is the configuration answer's. */
const operatorNotice = {
  region: "notice",
  files: ["components/operator-notice.tsx"],
} as const;

export const viewerNoticeOwners = {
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
} as const satisfies Record<string, Owner>;
