/**
 * The projects of the gallery page, in the page's order. Each owner agreed
 * to the listing. Each project has a light and a dark picture of one of its
 * own screens, which `apps/site/scripts/gallery-pictures.mjs` captures from
 * the ready publication of its `main` branch. The site serves the same
 * files, so the pictures have one home in the repository.
 */

/** One listed project: its address, its name and what it is. */
export interface GalleryProject {
  readonly name: string;
  readonly project: string;
  readonly summary: string;
  readonly workspace: string;
}

/** The listed projects. */
export const GALLERY_PROJECTS: readonly GalleryProject[] = [
  {
    name: "Mokly",
    project: "mokly",
    summary: "The design tool itself: the app, this website and the emails.",
    workspace: "firna",
  },
  {
    name: "Conductive",
    project: "conductive",
    summary:
      "A coding tool for the browser and the Mac, where agents work on their own branch.",
    workspace: "firna",
  },
];

/** A picture's scheme, which matches the page's scheme. */
export type GalleryScheme = "light" | "dark";

/** The repository path of one picture of a project. */
export function galleryPicture(
  project: GalleryProject,
  scheme: GalleryScheme,
): string {
  return `apps/site/gallery/${project.workspace}-${project.project}-${scheme}.webp`;
}
