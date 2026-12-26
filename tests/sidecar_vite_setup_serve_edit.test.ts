import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";

// Windows needs a permission for a link to a file.
const kinds = process.platform === "win32" ? ["file"] : ["file", "link"];

for (const kind of kinds)
  testViteVersions(
    `a Serve edit replaces the setup when a ${kind} replaces a folder in an unlisted extends folder`,
    async (context, vite) => {
      const fixture = await reviewFixture(context, "head", vite);
      const { root, write } = fixture;
      const settings = (file: string) =>
        JSON.stringify({ compilerOptions: { paths: { settings: [file] } } });
      await write("src/review.mockup.ts", reviewPage("__COPY__"));
      await write("before.ts", 'export default "before";');
      await write("after.ts", 'export default "after";');
      await write("tsconfig.json", '{"extends":"./bases/base"}');
      await write("src/tsconfig.json", "{}");
      await write("bases/base.json", settings("../before.ts"));
      await write("bases/base/other.txt", "");
      await write("bases/new.json", settings("../after.ts"));
      await write(
        "vite.config.mjs",
        "import copy from 'settings'; export default { define: { __COPY__: JSON.stringify(copy) } };",
      );
      const edit = () =>
        fixture.sidecar.call<BundleResult>("bundle", {
          ...fixture.params,
          capture: "serveEdit",
        });
      // A member that Mokly cannot read must not hide the folder.
      if (kind === "link")
        await fs.symlink("loop", path.join(root, "bases/base/loop"));
      const { compiled } = await edit();
      assert.deepEqual(fixture.sidecar.diagnostics, []);
      const base = path.join(root, "bases/base");
      // The core compares this entry without a request, also through a link.
      assert.deepEqual(compiled.reuseEvidence.inputs[base], { kind: "noFile" });
      await write("bases/base/later.txt", "");
      assert.equal((await edit()).reused, true);

      await fs.rm(base, { recursive: true });
      if (kind === "file") await write("bases/base", settings("../after.ts"));
      else await fs.symlink("new.json", base);
      await assert.rejects(edit(), { code: "fresh-worker-required" });
      await fixture.replaceWorker();
      assert.match(
        JSON.stringify(await fixture.render(await edit())),
        /<body>after<\/body>/,
      );
      await fixture.sidecar.call("shutdown");
    },
  );
