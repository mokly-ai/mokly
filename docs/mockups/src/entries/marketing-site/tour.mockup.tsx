import { defineUseCase } from "@mokly/mokly";

import { SITE_METADATA } from "../../screens/design/site/parts/metadata";

const screens = [
  "marketing-site/home",
  "marketing-site/docs",
  "marketing-site/changelog",
  "marketing-site/pricing",
  "marketing-site/download",
  "marketing-site/terms",
  "marketing-site/privacy",
  "marketing-site/complaints",
  "marketing-site/security",
] as const;

export default defineUseCase({
  ...SITE_METADATA,
  description:
    "Home to the documentation, changelog, pricing, download page and legal documents.",

  steps: screens.map((screenPath) => ({ screenPath })),
  tags: ["site", "canvas"],
  title: "Site tour",
});
