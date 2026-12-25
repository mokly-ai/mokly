import { builds, shortSha } from "./builds";
import { members } from "./product";
import { publication } from "./publications";

/**
 * The project of a drawn viewer: the project linked to its repository, whose
 * History lists commits, or a project with no GitHub link, whose History
 * lists uploads. Their SHAs can repeat, so a link names the project too.
 */
export type DrawnProject = "linked" | "unlinked";

/** The branch whose commits History lists: Cal's, in the linked project. */
export const historyBranch = {
  project: "linked",
  reference: publication.branch,
} as const satisfies { project: DrawnProject; reference: string };

/** The branch whose uploads History lists, in the unlinked project. */
export const uploadsBranch = {
  project: "unlinked",
  reference: publication.branch,
} as const satisfies { project: DrawnProject; reference: string };

/** The day groups of History, newest first, as the palette labels them. */
export const historyDays = ["Today", "Yesterday", "13 Sep"] as const;

export type HistoryDay = (typeof historyDays)[number];

/**
 * One commit of the branch that Cal reads, as History lists it: the first
 * line of its message, its author and its time. `stored` says whether a
 * stored render of the commit exists, which opens at once; a commit without
 * one opens its live screens. `buildFailed` marks the commit whose build
 * failed, which a member sees.
 */
export interface CommitRecord {
  sha: string;
  title: string;
  author: string;
  day: HistoryDay;
  time: string;
  stored: boolean;
  buildFailed?: boolean;
  current?: boolean;
}

const [cal, alex] = members;

/**
 * The newest commit: the push whose build runs, which the bar names while it
 * gets ready, and then offers.
 */
export const newestCommit: CommitRecord = {
  sha: shortSha(builds.running),
  title: "Tighten the hero spacing",
  author: cal.name,
  day: "Today",
  time: "16:30",
  stored: false,
};

/** The commit that the stage shows, which History marks Current. */
export const currentCommit: CommitRecord = {
  sha: publication.sha,
  title: "Add the pricing table",
  author: cal.name,
  day: "Today",
  time: "14:20",
  stored: true,
  current: true,
};

/** The commit whose build failed: the failed build's head. */
export const failedCommit: CommitRecord = {
  sha: shortSha(builds.failed),
  title: "Move checkout to the new form",
  author: alex.name,
  day: "Today",
  time: "11:47",
  stored: false,
  buildFailed: true,
};

/**
 * The branch's commits, newest first. The current one is the commit that the
 * stage shows, and the commit whose build failed is the failed build's head,
 * so a SHA reads the same in History, the bar and the build details.
 */
export const commits: readonly CommitRecord[] = [
  newestCommit,
  currentCommit,
  failedCommit,
  {
    sha: "5a1f9c3",
    title: "Rename Plans to Pricing",
    author: cal.name,
    day: "Today",
    time: "09:12",
    stored: true,
  },
  {
    sha: "c90d5e4",
    title: "Fix the account menu on phones",
    author: alex.name,
    day: "Yesterday",
    time: "18:52",
    stored: false,
  },
  {
    sha: "e0c4d78",
    title: "Use the shared footer",
    author: alex.name,
    day: "Yesterday",
    time: "18:40",
    stored: false,
  },
  {
    sha: "b62a015",
    title: "Start the storefront screens",
    author: cal.name,
    day: "Yesterday",
    time: "11:05",
    stored: true,
  },
  {
    sha: "a4c81f2",
    title: "Draw the first screens",
    author: cal.name,
    day: "13 Sep",
    time: "17:40",
    stored: true,
  },
];

/**
 * The commit that an old link opened, older than every commit of History's
 * page, so History pins it first. Its day is not a group of the page, so its
 * row names its date.
 */
export const olderCommit = {
  sha: "41b7e09",
  title: "Set up the sydney screens",
  author: cal.name,
  date: "2 Mar, 10:05",
  homeBanner: "Launch offer",
} as const;

/**
 * One upload of a project with no GitHub link, which has no commits to read:
 * its time and its commit's SHA. `failed` marks an upload that did not
 * become a stored render.
 */
export interface UploadRecord {
  sha: string;
  day: HistoryDay;
  time: string;
  failed?: boolean;
  current?: boolean;
}

/** The upload that the stage of that project shows, which says Current. */
export const currentUpload: UploadRecord = {
  sha: publication.sha,
  day: "Today",
  time: "14:20",
  current: true,
};

/** The uploads of that project's branch, newest first. */
export const uploads: readonly UploadRecord[] = [
  { sha: "3e8a1c4", day: "Today", time: "16:05", failed: true },
  currentUpload,
  { sha: "5a1f9c3", day: "Today", time: "09:12" },
  { sha: "e0c4d78", day: "Yesterday", time: "18:40" },
  { sha: "b62a015", day: "Yesterday", time: "11:05" },
];
