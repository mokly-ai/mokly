import { detailKey } from "../src/catalogue/detail_fences.js";
import { isComponentVariant } from "../src/catalogue/variants.js";
import { createCatalogue } from "../src/shell/catalogue.js";

import {
  detailPairs,
  type DetailFixtures,
  rawDetailFixtures,
  shellModelFixture,
} from "./catalogue_v10_fixture.js";

export function componentWorkspaceFixture() {
  const model = shellModelFixture();

  const catalogue = createCatalogue(model);

  const source = catalogue.byPath.get("components/action");

  if (source?.kind !== "component" || isComponentVariant(source))
    throw new Error("Missing component fixture");

  const sourceVariant = catalogue.hierarchy.variantsByPath.get(
    source.path,
  )?.[0];

  if (sourceVariant?.kind !== "component" || !isComponentVariant(sourceVariant))
    throw new Error("Missing component variant fixture");
  return { model, catalogue, source, sourceVariant };
}

/** The component workspace index and catalogue after one change to its details. */
export function editedComponentWorkspace(
  edit: (fixtures: DetailFixtures) => void,
) {
  const fixtures = rawDetailFixtures();
  edit(fixtures);
  const model = shellModelFixture(
    undefined,
    new Map(
      detailPairs(undefined, fixtures).map(([request, detail]) => [
        detailKey(request),
        detail,
      ]),
    ),
  );
  return { catalogue: createCatalogue(model), model };
}
