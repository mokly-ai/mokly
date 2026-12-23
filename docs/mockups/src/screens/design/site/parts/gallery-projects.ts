/**
 * The projects of the gallery page, in the page's order. The one list is
 * `apps/site/gallery/projects.json`, which the site page, the capture
 * script and the site's link check also read. Each owner agreed to the
 * listing. Each project has a light and a dark picture of one of its own
 * screens, which `apps/site/scripts/gallery-pictures.mjs` captures from the
 * ready publication of its default branch. The site serves the same files,
 * so the pictures have one home in the repository.
 */

import projects from "../../../../../../../apps/site/gallery/projects.json";

/** One listed project: its address, its name and what it is. */
export interface GalleryProject {
  readonly name: string;
  readonly project: string;
  readonly summary: string;
  readonly workspace: string;
}

/** The listed projects. */
export const GALLERY_PROJECTS: readonly GalleryProject[] = projects;

/** A picture's scheme, which matches the page's scheme. */
export type GalleryScheme = "light" | "dark";

/** The repository path of one picture of a project. */
export function galleryPicture(
  project: GalleryProject,
  scheme: GalleryScheme,
): string {
  return `apps/site/gallery/${project.workspace}-${project.project}-${scheme}.webp`;
}
