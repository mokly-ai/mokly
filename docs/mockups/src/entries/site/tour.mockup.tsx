import { defineUseCase } from "@mokly/mokly";

import { SITE_METADATA } from "../../screens/design/site/parts/metadata";

const screens = [
  "site/home",
  "site/docs",
  "site/changelog",
  "site/pricing",
  "site/download",
  "site/terms",
  "site/privacy",
  "site/complaints",
  "site/security",
] as const;

export default defineUseCase({
  ...SITE_METADATA,
  description:
    "Home to the documentation, changelog, pricing, download page and legal documents.",

  steps: screens.map((screenPath) => ({ screenPath })),
  tags: ["site", "canvas"],
  title: "Site tour",
});
