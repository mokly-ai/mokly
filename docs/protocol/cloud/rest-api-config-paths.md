# REST Config Paths

This is the config path sub-contract of [REST API](./rest-api.md).

## Config Paths

`GET /v1/github/repositories/{repositoryId}/config-paths`, operation
`listConfigPaths`, lists the Mokly configurations on the head commit of an
installed repository's default branch. It needs a session. It answers
`{paths: string[], complete: boolean}`. The path takes the repository ID
alone, as project creation does. The list is short and bounded, so it is not
paginated. GitHub App (`docs/protocol/cloud/github-app-server.md#installation-and-authorization`)
defines the repository reads.

The list holds a file path of that commit when all of these hold:

- Its last segment is exactly `mokly.config.json`, the name that the Mokly CLI
  searches for.
- It is a valid config path, as
  [Platform model](./platform-model.md#projects-and-visibility) defines.
- No segment is `node_modules`.

The paths sort by segment count, then by byte order, so a root configuration
comes first. The list holds at most 20 paths.

`complete` is false when GitHub truncates the tree, when the tree is too large
to read, or when the 20-path cap drops a match. A tree that is too large to
read gives `{paths: [], complete: false}`, not an error. A default branch that
does not exist, as in an empty repository, gives `{paths: [], complete: true}`.
The repository form then keeps its default config path.

The repository must be active, in an active, connected installation bound to a
workspace where the caller is an active member. Any other repository returns
`not-found`, so a guessed ID discloses nothing. For a member whose role may not
create a project, such as a reviewer, the operation returns
`permission-denied`, the reason that project creation returns for that role.
A file list of a private repository discloses more than
its name, so the read follows the project creation rule, not the wider
repository list rule.

Without GitHub configuration the operation returns `operation-unavailable`. A
GitHub rate limit returns `rate-limited`. A GitHub outage returns
`unavailable`, as it does for the other GitHub operations.
