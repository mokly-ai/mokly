import type { BuildLogChunk } from "../api/types";

import { installPollClock, nextPoll } from "./build-clock";
import { write } from "./build-double";
import { outputView } from "./build-output";
import { buildScenario } from "./build-scenario";
import { expect, open, test } from "./harness";
import { build, buildId } from "./viewer/build-fixtures";

/**
 * A progress line that the CLI redraws in place, on the desktop build card.
 * The output rules of `docs/protocol/cloud/viewer-builds.md` let a lone
 * carriage return make the next text of the same stream, also in a later
 * chunk, replace the open line: each count takes the place of the one before,
 * and the phase's end line ends the line.
 */

/** One chunk of the publish step's standard output. */
function published(text: string): Pick<BuildLogChunk, "text" | "step"> {
  return { text, step: "publish" };
}

test("a redrawn progress line updates in place across polls", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const scenario = await buildScenario(page, "build-output-redraw");
  const { double, projectId } = scenario;
  const id = buildId(91);
  double.builds.set(id, build({ id, projectId, step: "publish" }));
  write(double, id, [
    { text: "$ mokly publish\n", stream: "system", step: "publish" },
    published("Loading configuration…\r"),
    published("Loading configuration (347ms)\n"),
    published("Rendering catalogue…\r"),
    published("Rendering catalogue · 1 of 3 documents\r"),
  ]);
  await installPollClock(page);
  await open(page, scenario.buildAt(id));
  const output = page.getByRole("region", { name: "Output" });
  const rendering = output.getByText(/^Rendering catalogue/);
  await expect(rendering).toHaveText([
    "Rendering catalogue · 1 of 3 documents",
  ]);

  // A later poll reads the next count, which takes the place of the first.
  write(double, id, [published("Rendering catalogue · 2 of 3 documents\r")]);
  await nextPoll(page);
  await expect(rendering).toHaveText([
    "Rendering catalogue · 2 of 3 documents",
  ]);
  await expect(output).not.toContainText("1 of 3 documents");
  await expect
    .poll(async () => (await output.evaluate(outputView)).newest)
    .toBe("Rendering catalogue · 2 of 3 documents");

  // The end line takes the place of the last count and ends the line.
  write(double, id, [published("Rendering catalogue (1.2s)\n")]);
  await nextPoll(page);
  await expect(rendering).toHaveText(["Rendering catalogue (1.2s)"]);
  await expect(output).not.toContainText("of 3 documents");
  await expect
    .poll(async () => (await output.evaluate(outputView)).newest)
    .toBe("Rendering catalogue (1.2s)");
});
