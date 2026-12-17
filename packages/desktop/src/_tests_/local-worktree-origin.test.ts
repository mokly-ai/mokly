import assert from "node:assert/strict";
import test from "node:test";

import { bridgeFixture, linkedId, mainId } from "./local-ipc-fixture.js";

test("both repository replies give each checkout its own origin", async () => {
  const mainStarted = Promise.withResolvers<void>();
  const mainOrigin = Promise.withResolvers<string>();
  const fixture = bridgeFixture((folder) => {
    if (folder === "/git/main") {
      mainStarted.resolve();
      return mainOrigin.promise;
    }
    assert.equal(folder, "/git/linked");
    return "git@github.com:Acme/Fork.git\n";
  });
  const configPath = "mokly.config.json";
  await fixture.store.add({ folder: "/git/main", configPath });

  const pending = fixture.invoke("repositories");
  await mainStarted.promise;
  const startedFolders = fixture.gitCalls.map(([folder]) => folder);
  mainOrigin.resolve("https://reader:secret@github.com/Acme/Main.git\n");
  const repository = {
    folder: "/git/main",
    name: "main",
    configPath,
    checkouts: [
      {
        id: mainId,
        folder: "/git/main",
        branch: "main",
        host: { state: "starting" },
        origin: { host: "github.com", owner: "Acme", name: "Main" },
      },
      {
        id: linkedId,
        folder: "/git/linked",
        branch: null,
        host: { state: "stopped" },
        origin: { host: "github.com", owner: "Acme", name: "Fork" },
      },
    ],
  };
  assert.deepEqual(await pending, {
    homeFolder: "/reader",
    repositories: [repository],
  });
  assert.deepEqual(startedFolders, ["/git/main", "/git/linked"]);

  await fixture.invoke("chooseFolder");
  assert.deepEqual(
    await fixture.invoke("addRepository", "/git/linked/src", configPath),
    { status: "added", repository, checkoutId: linkedId },
  );
});
