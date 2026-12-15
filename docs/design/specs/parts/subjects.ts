import { PREVIOUS_PATHS } from "./entry_paths.js";
import type { CatalogueTag } from "./tags.js";

/** Product subjects depicted by the design catalogue, independent of link ids. */
export type ScreenSubject =
  | "welcome"
  | "details"
  | "farewell"
  | "survey"
  | "invite"
  | "archive"
  | "timeline"
  | "welcomeError"
  | "welcomeErrorReparented"
  | "invoice"
  | "profile"
  | "profileSecurity";

interface SubjectMetadata {
  /** The address that a screen declares, which the Address row shows. */
  address?: string;
  description: string;
  /** The path a moved entry had at the branch point. */
  previousPath?: string;
  /** Whether the entry names a document a reader can still open. */
  relatedDocs: boolean;
  schemes: string;
  source: string;
  tags: readonly CatalogueTag[];
  tour: boolean;
}

const removed = {
  relatedDocs: false,
  schemes: "light",
  source: "Previous version",
  tags: [],
  tour: false,
} as const;

/** Inspector context for each pictured screen, including the retired examples. */
export const SUBJECTS: Record<ScreenSubject, SubjectMetadata> = {
  welcome: {
    address: "example.test/welcome",
    description: "A linked landing screen for the neutral fixture.",
    relatedDocs: true,
    schemes: "light, dark",
    source: "specs/catalogue.tsx",
    tags: ["forms", "onboarding"],
    tour: true,
  },
  details: {
    address: "example.test/details",
    description: "Additional context for the example catalogue.",
    relatedDocs: true,
    schemes: "light, dark",
    source: "specs/catalogue.tsx",
    tags: ["forms"],
    tour: true,
  },
  farewell: {
    ...removed,
    description: "Farewell was removed from the catalogue.",
  },
  survey: {
    ...removed,
    description: "The reader survey was removed from the catalogue.",
  },
  invite: {
    ...removed,
    description: "The invite screen was removed from the catalogue.",
  },
  archive: {
    ...removed,
    description: "The archive screen was removed from the catalogue.",
  },
  timeline: {
    ...removed,
    description: "The timeline was removed from the catalogue.",
  },
  welcomeError: {
    description: "Welcome after saving failed was removed from the catalogue.",
    relatedDocs: false,
    schemes: "light, dark",
    source: "Previous version",
    tags: ["forms"],
    tour: false,
  },
  invoice: {
    description:
      "An invoice with its line items, the amount due, and a way to pay.",
    previousPath: PREVIOUS_PATHS.invoice,
    relatedDocs: false,
    schemes: "light",
    source: "specs/account/billing/invoice.screen.html",
    tags: [],
    tour: false,
  },
  profile: {
    description:
      "The account holder's name, email address, and photo, with the settings kept beside them.",
    relatedDocs: false,
    schemes: "light",
    source: "specs/account/profile/index.mockup.tsx",
    tags: [],
    tour: false,
  },
  profileSecurity: {
    description: "The password, two-step sign-in, and signed-in devices.",
    relatedDocs: false,
    schemes: "light",
    source: "specs/account/profile/security.mockup.tsx",
    tags: [],
    tour: false,
  },
  welcomeErrorReparented: {
    description: "Welcome after saving failed was removed from the catalogue.",
    relatedDocs: false,
    schemes: "light, dark",
    source: "Previous version",
    tags: ["forms"],
    tour: false,
  },
};
