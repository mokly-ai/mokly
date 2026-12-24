import assert from "node:assert/strict";
import test from "node:test";

import {
  publishRelease,
  releaseArtifacts,
} from "../../scripts/release-assets.mjs";

const artifacts = [
  {
    name: "Mokly-linux-x86_64.AppImage",
    file: "/build/Mokly-linux-x86_64.AppImage",
    size: 12,
    sha256: "a".repeat(64),
  },
  {
    name: "Mokly-linux-amd64.deb",
    file: "/build/Mokly-linux-amd64.deb",
    size: 34,
    sha256: "b".repeat(64),
  },
  {
    name: "latest-linux.yml",
    file: "/build/latest-linux.yml",
    size: 56,
    sha256: "c".repeat(64),
  },
];
const remoteAssets = () =>
  artifacts.map((asset) => ({ ...asset, state: "uploaded" }));
const identity = {
  owner: "mokly-ai",
  repo: "mokly-desktop",
  tag: "v1.2.3",
  platform: "linux" as const,
};

function fixture(
  options: {
    before?: ReturnType<typeof remoteAssets>;
    after?: ReturnType<typeof remoteAssets>;
    skipped?: string[];
    release?: { id: number } | null;
    remote?: { id?: number; draft?: boolean; tag_name?: string };
    remoteAfterUploads?: { draft?: boolean; tag_name?: string };
  } = {},
) {
  const calls: string[] = [];
  const publisher = {
    _release: {
      value: Promise.resolve(
        options.release === undefined ? { id: 7 } : options.release,
      ),
    },
    uploaded: new Set<string>(),
    async upload({ file }: { file: string }) {
      calls.push(`upload ${file}`);
      const artifact = artifacts.find((item) => item.file === file)!;
      if (!options.skipped?.includes(artifact.name))
        this.uploaded.add(artifact.name);
    },
  };
  let reads = 0;
  const github = {
    async release(id: number) {
      calls.push(`release ${id}`);
      return {
        id: 7,
        draft: true,
        prerelease: false,
        tag_name: "v1.2.3",
        ...options.remote,
        ...(publisher.uploaded.size > 0 ? options.remoteAfterUploads : {}),
      };
    },
    async assets(id: number) {
      calls.push(`assets ${id}`);
      return reads++ === 0
        ? (options.before ?? [])
        : (options.after ?? remoteAssets());
    },
  };
  return { calls, publisher, github };
}

test("release inventory includes packages, blockmaps and update metadata only", async () => {
  const names = [
    "Mokly-mac-arm64.dmg",
    "Mokly-mac-x64.zip",
    "Mokly-linux-x86_64.AppImage",
    "Mokly-linux-amd64.deb",
    "Mokly-mac-arm64.dmg.blockmap",
    "latest-mac.yml",
    "latest-linux.yml",
    "builder-debug.yml",
    "builder-effective-config.yaml",
    "linux-unpacked",
  ];
  const inspected: string[] = [];
  const found = await releaseArtifacts("/build", {
    async readdir() {
      return names;
    },
    async stat(file: string) {
      inspected.push(file);
      return { size: 12, isFile: () => true };
    },
  });
  assert.deepEqual(
    found.map((item) => item.name),
    names.slice(0, 7).sort(),
  );
  assert.equal(inspected.length, 7);
  await assert.rejects(
    releaseArtifacts("/build", {
      async readdir() {
        return [];
      },
      async stat() {
        throw new Error("unexpected stat");
      },
    }),
    /No release artifacts/,
  );
});

test("a complete draft is checked by id and returns the verified platform manifest", async () => {
  const { calls, publisher, github } = fixture();
  const manifest = await publishRelease(artifacts, publisher, github, identity);
  assert.deepEqual(calls, [
    "assets 7",
    "release 7",
    ...artifacts.map((asset) => `upload ${asset.file}`),
    "release 7",
    "assets 7",
  ]);
  assert.deepEqual(manifest, {
    owner: "mokly-ai",
    repo: "mokly-desktop",
    tag: "v1.2.3",
    release: 7,
    platform: "linux",
    assets: [
      { name: "Mokly-linux-x86_64.AppImage", size: 12, sha256: "a".repeat(64) },
      { name: "Mokly-linux-amd64.deb", size: 34, sha256: "b".repeat(64) },
      { name: "latest-linux.yml", size: 56, sha256: "c".repeat(64) },
    ],
  });
});

test("the final upload check rejects a published release or a different tag", async () => {
  for (const remoteAfterUploads of [{ draft: false }, { tag_name: "v1.2.4" }]) {
    const { calls, publisher, github } = fixture({ remoteAfterUploads });
    await assert.rejects(
      publishRelease(artifacts, publisher, github, identity),
      /Release 7 is not a draft with tag v1\.2\.3/,
    );
    assert.deepEqual(calls, [
      "assets 7",
      "release 7",
      ...artifacts.map((asset) => `upload ${asset.file}`),
      "release 7",
    ]);
  }
});

test("a published release, a draft with an unprefixed tag or another release gets no upload", async () => {
  for (const remote of [{ draft: false }, { tag_name: "1.2.3" }, { id: 8 }]) {
    const { calls, publisher, github } = fixture({ remote });
    await assert.rejects(
      publishRelease(artifacts, publisher, github, identity),
      /Release 7 is not a draft with tag v1\.2\.3/,
    );
    assert.deepEqual(calls, ["assets 7", "release 7"]);
  }
});

const wrongBuilds: [string, typeof artifacts, RegExp][] = [
  [
    "without its update file",
    artifacts.slice(0, 2),
    /linux build is not the fixed release set, so nothing was uploaded\. Missing release files are latest-linux\.yml\./,
  ],
  [
    "with an extra installer",
    [
      ...artifacts,
      {
        name: "Mokly-linux-arm64.deb",
        file: "/build/Mokly-linux-arm64.deb",
        size: 78,
        sha256: "d".repeat(64),
      },
    ],
    /linux build is not the fixed release set, so nothing was uploaded\. Extra release files are Mokly-linux-arm64\.deb\./,
  ],
];

for (const [scenario, build, reason] of wrongBuilds) {
  test(`a build ${scenario} gets no upload`, async () => {
    const { calls, publisher, github } = fixture();
    await assert.rejects(
      publishRelease(build, publisher, github, identity),
      reason,
    );
    assert.deepEqual(calls, ["assets 7"]);
  });
}

test("a skipped publisher fails even if matching assets appear remotely", async () => {
  const { publisher, github } = fixture({ skipped: [artifacts[1].name] });
  await assert.rejects(
    publishRelease(artifacts, publisher, github, identity),
    /Mokly-linux-amd64\.deb.*new package version/s,
  );
});

test("a partial, truncated or unfinished release fails", async () => {
  for (const after of [
    remoteAssets().slice(1),
    remoteAssets().map((item, index) =>
      index === 0 ? { ...item, size: 0 } : item,
    ),
    remoteAssets().map((item, index) =>
      index === 0 ? { ...item, state: "starter" } : item,
    ),
  ]) {
    const { publisher, github } = fixture({ after });
    await assert.rejects(
      publishRelease(artifacts, publisher, github, identity),
      /Mokly-linux-x86_64\.AppImage.*new package version/s,
    );
  }
});

test("a publisher skip fails before uploads", async () => {
  const { calls, publisher, github } = fixture({ release: null });
  await assert.rejects(
    publishRelease(artifacts, publisher, github, identity),
    /skipped.*new package version/s,
  );
  assert.deepEqual(calls, []);
});

test("existing assets without a matching record fail before uploads and remain untouched", async () => {
  const before = remoteAssets();
  const { calls, publisher, github } = fixture({ before });
  await assert.rejects(
    publishRelease(artifacts, publisher, github, identity),
    /already published.*new package version/s,
  );
  assert.deepEqual(calls, ["assets 7"]);
  assert.deepEqual(before, remoteAssets());
});
