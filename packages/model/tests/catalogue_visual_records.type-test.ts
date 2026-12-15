import type {
  CatalogueComponent,
  CatalogueComponentParent,
  CatalogueScreen,
  CatalogueScreenParent,
} from "../src/index.js";

declare const screen: CatalogueScreen;
declare const component: CatalogueComponent;
declare const screenParent: CatalogueScreenParent;
declare const componentParent: CatalogueComponentParent;

const screenOwner: string =
  "variantOf" in screen ? screen.variantOf : screen.detailId;
const componentOwner: string =
  "variantOf" in component ? component.variantOf : component.detailId;

// @ts-expect-error A current screen cannot carry both a detail ID and a parent path.
const mixedScreen: CatalogueScreen = {
  kind: "screen",
  path: "home/empty",
  title: "Empty home",
  tags: [],
  details: { sourcePath: "specs/home.mockup.tsx" },
  changes: { status: "disabled" },
  colorSchemes: ["light"],
  views: [],
  useCasePaths: [],
  detailId: "a".repeat(64),
  variantOf: "home",
};

// @ts-expect-error A current component cannot carry both a detail ID and a parent path.
const mixedComponent: CatalogueComponent = {
  kind: "component",
  path: "button/disabled",
  title: "Disabled button",
  tags: [],
  details: { sourcePath: "specs/button.mockup.tsx" },
  changes: { status: "disabled" },
  colorSchemes: ["light"],
  views: [],
  slots: [],
  suppliedSlots: [],
  comparison: { status: "disabled" },
  detailId: "b".repeat(64),
  variantOf: "button",
};

// @ts-expect-error The spread keeps the screen parent's detail ID.
const mixedScreenSpread: CatalogueScreen = {
  ...screenParent,
  variantOf: "home",
};

// @ts-expect-error The spread keeps the component parent's detail ID.
const mixedComponentSpread: CatalogueComponent = {
  ...componentParent,
  variantOf: "button",
};

void [
  screenOwner,
  componentOwner,
  mixedScreen,
  mixedComponent,
  mixedScreenSpread,
  mixedComponentSpread,
];
