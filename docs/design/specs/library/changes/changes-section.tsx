import { defineComponent, mockLink } from "@mokly/mokly";

import { ComparisonEvidence } from "../../../../../packages/ui/src/comparison-evidence/comparison-evidence.js";
import {
  CANVAS_PAGES,
  WELCOME_MODES,
} from "../../canvas/parts/destinations.js";
import { PAGE_STYLE_COPY } from "../../parts/stylesheet_evidence.js";
import { libraryMetadata } from "../metadata.js";
import type { LibraryProps } from "../schemas.js";

import { ChangesSectionView } from "./changes-section.view.js";
import { compareModes } from "./compare-modes.js";
import { ComparisonFold } from "./comparison_fold.js";

const propSchema = {
  type: "object",
  additionalProperties: false,
  properties: {},
} as const;
/**
 * The host's own content, such as a check's result; the compare modes; and
 * the comparison details, a fold or a use case's changed steps.
 */
const slots = ["host", "modes", "details"] as const;
export type ChangesSectionProps = LibraryProps<typeof propSchema, typeof slots>;

/** Welcome in Current, where each mode opens its artboard. */
const welcomeModes = (
  <compareModes.Component
    mode="current"
    scrollTogether
    destinations={WELCOME_MODES}
  />
);

/** The changed stylesheet of a page, which the details count and name. */
const stylesheet = {
  lead: PAGE_STYLE_COPY.files,
  stylesheets: [
    {
      path: "styles/handbook.css",
      outcomes: [
        {
          lead: PAGE_STYLE_COPY.matched,
          selectors: ["article h2"],
        },
      ],
    },
  ],
} as const;

/** The changed steps of a use case, which stand open without a fold. */
function ChangedSteps() {
  return (
    <ComparisonEvidence
      changedSteps={[
        {
          key: "welcome",
          title: "Welcome",
          href: mockLink(CANVAS_PAGES.overview),
        },
      ]}
      mark="data-workspace-evidence"
    />
  );
}

export const changesSection = defineComponent({
  ...libraryMetadata(
    "changes",
    "changes-section",
    "Changes section",
    "The Changes section of Browse: the host's content, the compare modes, and the comparison details in a closed fold.",
  ),
  propSchema,
  props: {},
  slots,
  render: ChangesSectionView,
  variants: [
    {
      slug: "screen",
      title: "Changed screen",
      props: {},
      slots: {
        modes: welcomeModes,
        details: (
          <ComparisonFold
            ignored={["example-nav"]}
            mark="data-workspace-evidence"
            reasons={[{ key: "material", text: "Rendered content changed." }]}
          />
        ),
      },
    },
    {
      slug: "page",
      title: "Changed page",
      props: {},
      slots: {
        details: (
          <ComparisonFold files={stylesheet} mark="data-page-evidence" />
        ),
      },
    },
    {
      slug: "page-open",
      title: "Comparison details open",
      props: {},
      slots: {
        details: (
          <ComparisonFold files={stylesheet} mark="data-page-evidence" open />
        ),
      },
    },
    {
      slug: "use-case",
      title: "Changed use case",
      props: {},
      slots: {
        details: <ChangedSteps />,
      },
    },
    {
      slug: "host",
      title: "Host content",
      props: {},
      slots: {
        host: (
          <div>The content of the host, such as the result of a check.</div>
        ),
        modes: welcomeModes,
      },
    },
  ],
});
