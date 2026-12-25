/**
 * The operator's notices that the notice bar draws, one for each color. The
 * configuration answer carries the text, the color and whether a reader can
 * close the notice.
 */
export const operatorNotices = {
  neutral: {
    text: "The new viewer is on for every project.",
    dismissible: true,
  },
  blue: {
    text: "Maintenance starts on Sunday at 09:00 UTC.",
    dismissible: true,
  },
  green: { text: "Builds are back to normal.", dismissible: true },
  amber: {
    text: "Builds are slow today. We are working on it.",
    dismissible: true,
  },
  red: { text: "Builds are down. We are working on it.", dismissible: false },
} as const;

/** The color of an operator's notice. */
export type NoticeColor = keyof typeof operatorNotices;

/** The name of the notice bar's Close. */
export const closeNotice = "Close notice";
