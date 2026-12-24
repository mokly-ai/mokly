/**
 * The projects of the gallery page. `gallery/projects.json` is the one list,
 * beside the pictures. The page, the capture script, the link check and the
 * site mockups read it. Mokly lists its own projects and the projects whose
 * owners agreed by email, and each entry records the date of that agreement
 * and no contact address, because the repository is public.
 *
 * This module imports nothing else of the site, so that the capture script
 * runs in Node without a build step.
 */

import projects from "../gallery/projects.json" with { type: "json" };

/** One listed project. */
export interface GalleryProject {
  /** The date on which the owner agreed to the listing, as `YYYY-MM-DD`. */
  readonly agreed: string;
  /** The name that the card shows. */
  readonly name: string;
  /** The project's slug in its workspace. */
  readonly project: string;
  /** The catalogue screen that the pictures show. */
  readonly screen: string;
  /** What the project is, in one sentence. */
  readonly summary: string;
  /** The slug of the workspace that owns the project. */
  readonly workspace: string;
}

/** The listed projects, in the page's order. */
export const GALLERY_PROJECTS: readonly GalleryProject[] = projects;

/** A picture's scheme, which matches the page's scheme. */
export type GalleryScheme = "light" | "dark";

/** The schemes of each project's two pictures. */
export const GALLERY_SCHEMES: readonly GalleryScheme[] = ["light", "dark"];

/** The size of every picture: a card about 600 CSS pixels wide at 2x. */
export const PICTURE_SIZE = { height: 750, width: 1200 } as const;

/**
 * The application address of a project, such as `/firna/mokly`: a relative
 * link that names no branch, commit or publication.
 */
export function projectAddress(project: GalleryProject): string {
  return `/${project.workspace}/${project.project}`;
}

/** The file name of one picture under `gallery/`, such as `firna-mokly-dark.webp`. */
export function pictureName(
  project: GalleryProject,
  scheme: GalleryScheme,
): string {
  return `${project.workspace}-${project.project}-${scheme}.webp`;
}
