/**
 * The projects of the gallery page: one frame on the canvas for each
 * project, in a grid of two columns on desktop and one on mobile. Each
 * frame is one link that opens the project in the application, and is
 * labelled with the project's address. It shows a picture of one of the
 * project's own screens, the project's name, what it is and the drawn
 * Open. The first frame is selected, with its corner handles; hovering
 * another frame draws a signal ring, as on the pricing plans.
 */

import { MockLink } from "@mokly/mokly";

import { useRepositoryFile } from "../../../../resource-root";

import { classNames } from "./class-names.js";
import { SiteFrameLabel } from "./frame-label.js";
import {
  GALLERY_PROJECTS,
  galleryPicture,
  type GalleryProject,
  type GalleryScheme,
} from "./gallery-projects.js";
import { PUBLIC_PROJECT_SCREEN } from "./links.js";
import { SiteSelection } from "./selection.js";

/** The pixel size of every picture, which holds the frame's place. */
const PICTURE_SIZE = { height: 750, width: 1200 } as const;

/** The schemes of the two pictures, which the page's scheme chooses from. */
const SCHEMES: readonly GalleryScheme[] = ["light", "dark"];

/**
 * One picture of the project in one scheme. The picture repeats the name
 * beside it, so it is decorative. The stylesheet shows only the picture of
 * the page's scheme, and the hidden one is not announced. A low fetch
 * priority keeps the pictures behind the page's own files and out of the
 * document's preloads.
 */
function GalleryPicture({
  project,
  scheme,
}: {
  project: GalleryProject;
  scheme: GalleryScheme;
}) {
  return (
    <img
      alt=""
      className={`site-gallery-image site-gallery-image--${scheme}`}
      decoding="async"
      fetchPriority="low"
      height={PICTURE_SIZE.height}
      src={useRepositoryFile(galleryPicture(project, scheme))}
      width={PICTURE_SIZE.width}
    />
  );
}

/**
 * One project frame: the whole frame is one link, named "Open" and the
 * project's name, and described by what the project is.
 */
function GalleryCard({
  project,
  selected,
}: {
  project: GalleryProject;
  selected: boolean;
}) {
  const id = `gallery-${project.workspace}-${project.project}`;
  return (
    <li className="site-gallery-item">
      <MockLink
        aria-describedby={`${id}-summary`}
        aria-labelledby={`${id}-open ${id}-name`}
        className={classNames(
          "site-gallery-card",
          selected && "site-gallery-card--selected",
        )}
        to={PUBLIC_PROJECT_SCREEN}
      >
        <SiteFrameLabel
          name={`${project.workspace}/${project.project}`}
          selected={selected}
        />
        <span className="site-gallery-picture">
          {SCHEMES.map((scheme) => (
            <GalleryPicture key={scheme} project={project} scheme={scheme} />
          ))}
        </span>
        <div className="site-gallery-card-row">
          <div className="site-gallery-card-text">
            <h2 className="site-gallery-name" id={`${id}-name`}>
              {project.name}
            </h2>
            <span className="site-gallery-summary" id={`${id}-summary`}>
              {project.summary}
            </span>
          </div>
          <span className="site-gallery-open">
            <span id={`${id}-open`}>Open</span>{" "}
            <span aria-hidden="true" className="site-button-arrow">
              &#8594;
            </span>
          </span>
        </div>
        {selected ? <SiteSelection handles="corners" /> : null}
      </MockLink>
    </li>
  );
}

/** The project grid, with the first project selected. */
export function GalleryCards() {
  return (
    <ul className="site-gallery-grid">
      {GALLERY_PROJECTS.map((project, index) => (
        <GalleryCard
          key={`${project.workspace}/${project.project}`}
          project={project}
          selected={index === 0}
        />
      ))}
    </ul>
  );
}
