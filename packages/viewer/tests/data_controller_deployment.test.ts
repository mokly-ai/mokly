import assert from "node:assert/strict";
import { test } from "node:test";

import { detailFileFixture, indexFixture } from "./catalogue_reader_fixture.js";
import { controllerFixture } from "./data_controller_fixture.js";
import { flush } from "./data_fakes.js";

const HOME = "product/browse/home";

test("an accepted detail does not wait for deployment readiness", async () => {
  const fixture = controllerFixture(indexFixture(), { static: true });
  fixture.navigate("/view/guide/");
  fixture.source.detail("guide").resolve(detailFileFixture({ path: "guide" }));
  await flush();
  assert.equal(fixture.commits.length, 1);
});

test("an accepted detail installs while deployment readiness is pending", async () => {
  const fixture = controllerFixture(indexFixture(), { static: true });
  fixture.navigate("/view/guide/");
  fixture.source.detail("guide").resolve(detailFileFixture({ path: "guide" }));
  await flush();
  fixture.navigate("/view/tour/");
  fixture.source.detail("tour").resolve(detailFileFixture({ path: "tour" }));
  fixture.source.detail(HOME).resolve(detailFileFixture({ path: HOME }));
  await flush();
  assert.equal(fixture.commits.length, 3);
  assert.equal(fixture.source.deployments.length, 1);
  assert.equal(fixture.source.deployment().signal.aborted, false);
});

test("a use-case step click keeps its deployment check", async () => {
  const fixture = controllerFixture(indexFixture(), { static: true });
  fixture.navigate("/view/guide/");
  fixture.source.detail("guide").resolve(detailFileFixture({ path: "guide" }));
  await flush();
  fixture.navigate("/view/tour/");
  const deployment = fixture.source.deployment();
  fixture.navigate(`/view/${HOME}/`);
  assert.equal(deployment.signal.aborted, false);
});

test("a repeated call after a detail commit keeps its deployment check", async () => {
  const fixture = controllerFixture(indexFixture(), { static: true });
  fixture.navigate("/view/guide/");
  fixture.source.detail("guide").resolve(detailFileFixture({ path: "guide" }));
  await flush();
  fixture.navigate("/view/tour/");
  fixture.source.detail(HOME).resolve(detailFileFixture({ path: HOME }));
  await flush();
  const deployment = fixture.source.deployment();
  fixture.navigate("/view/tour/");
  assert.equal(deployment.signal.aborted, false);
});

test("a first request that repeats after an abort does not check deployment", () => {
  const fixture = controllerFixture(indexFixture(), { static: true });
  fixture.navigate(`/view/${HOME}/`);
  fixture.controller.abortLoads();
  fixture.controller.request([{ path: HOME }]);
  assert.equal(fixture.source.deployments.length, 0);
});
