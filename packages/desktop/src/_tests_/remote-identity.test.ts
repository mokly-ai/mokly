import assert from "node:assert/strict";
import test from "node:test";

import { remoteIdentity } from "../remote-identity.js";

test("URL and scp remotes strip credentials and keep nested owners", () => {
  for (const remote of [
    "https://user:password@EXAMPLE.com/group/sub/project.git",
    "ssh://git@example.com:2222/group/sub/project.git",
    "git@example.com:group/sub/project.git",
  ]) {
    assert.deepEqual(remoteIdentity(remote), {
      host: "example.com",
      owner: "group/sub",
      name: "project",
    });
  }

  for (const remote of [
    "https://github.com/Example/Project.git",
    "git@github.com:Example/Project.git",
  ]) {
    assert.deepEqual(remoteIdentity(remote), {
      host: "github.com",
      owner: "Example",
      name: "Project",
    });
  }
});

test("local paths, invalid remote paths, and URL queries or fragments have no identity", () => {
  for (const remote of [
    "/tmp/repository",
    "file:///tmp/repository",
    "https://example.com/group/../project",
    "https://example.com/group/project?private=1",
    "C:\\local\\repo",
    "https://example.com/group/project?",
    "https://example.com/group/project#",
    "https://example.com/group/project#head",
    // Git reads an address with a slash before its first colon as a path.
    "github.com/team:catalogue",
    "dir/git@github.com:team/catalogue",
  ]) {
    assert.equal(remoteIdentity(remote), null, remote);
  }
});

test("remote identities reject invalid hosts, segments and byte lengths", () => {
  for (const remote of [
    "host:../repo",
    "host:owner/.git",
    "host:owner/repo space",
    "host:owner/",
    "-host:owner/repo",
    "host-:owner/repo",
    "host..example:owner/repo",
    `${"a".repeat(64)}.example:owner/repo`,
    `${Array(4).fill("a".repeat(63)).join(".")}:owner/repo`,
    `host:${"a".repeat(256)}/repo`,
    `host:owner/${"a".repeat(256)}`,
    "host_name:owner/repo",
  ]) {
    assert.equal(remoteIdentity(remote), null, remote);
  }
});

test("remote identities remove exactly one Git suffix", () => {
  assert.deepEqual(remoteIdentity("example.com:owner/project.git.git"), {
    host: "example.com",
    owner: "owner",
    name: "project.git",
  });
});
