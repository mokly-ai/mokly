import { defineUseCase } from "@mokly/mokly";

const screens = [
  "marketing-site/home",
  "marketing-site/docs",
  "marketing-site/changelog",
  "marketing-site/gallery",
  "marketing-site/pricing",
  "marketing-site/download",
  "marketing-site/terms",
  "marketing-site/privacy",
  "marketing-site/complaints",
  "marketing-site/security",
] as const;

export default defineUseCase({
  description:
    "Home to the documentation, changelog, gallery, pricing, download page and legal documents.",

  steps: screens.map((screenPath) => ({ screenPath })),
  tags: ["site", "canvas"],
  title: "Site tour",
});
