# Agent Sessions: Local

Status: Not built. Milestones 9 (`plans/desktop-local-mode.md#milestone-9-local-agent-data-in-the-app`) and 10 (`plans/desktop-local-mode.md#milestone-10-local-agent-tab`) of the desktop local mode plan build the local Agent tab. Milestones 11 (`plans/desktop-local-mode.md#milestone-11-start-places`) and 12 (`plans/desktop-local-mode.md#milestone-12-start-place-picker`) build the start places.

This is the local sub-contract of [Agent sessions](./agent-sessions.md). In
the desktop app's [local mode](./desktop-local-mode.md), the Agent tab runs
Claude sessions in a checkout on the reader's computer. The checkout's
[local host](../mokly-local-host-agents.md) runs each turn with the reader's
own `claude` login and keeps the record on the computer. A local session needs
no Mokly sign-in, no GitHub account and no Mokly API.

## Sessions

- A local session is one runner thread in the host of its checkout. It works
  on the checkout's files and its branch, as they are.
- An agent acts with the reader's full rights, with no approval prompts, as
  [Local host agents](../mokly-local-host-agents.md#runner) decides.
- Git and `gh` use the reader's own saved logins. Claude commits and pushes as
  the reader does in a terminal.
- A local session takes its title from its first message, by the
  [record's rule](../mokly-local-host-agents.md#record). Decision: no title
  model, because the cloud's title key never leaves the cloud.
- A turn stops after 2 hours, as on the cloud.
- The app maps the host's events to the Agent tab's log, so the log, its
  steps, subagent threads, turn ends and changed files read as on the cloud.

## The Local Agent Tab

The Agent tab of a checkout is the
[cloud's Agent tab](./viewer-chrome-agent.md#the-agent-tab), with these
differences:

- Every reader of the checkout has the tab, signed in or not.
- It has no branch line, because the pill names the branch.
- It shows no credit line, no spent notice, no no-login notice, no line for a
  skipped login, no Team card, no GitHub sign-in notice, and no start steps of
  a sandbox. These belong to the cloud's logins, pools and sandboxes.
- The line over the composer names the kind of the reader's Claude login, as
  `claude auth status` reports it: the subscription with its email, or "API
  key · billed per use". Reason: an API key in the reader's environment
  switches `claude` to API billing.
- The model menu offers the models and the efforts that the host's runner
  offers.
- A press on a changed file's chip opens its diff, as on the cloud. The diff
  comes from the host's [diff request](../mokly-local-host-agents.md#diffs).
- The × of a tab and the session history work as on the cloud, for the one
  reader of the app. The shell keeps the hidden tabs of each checkout in its
  repository store, across restarts. Decision: the shell keeps them, because
  they are view state of the reader. Hide and show requests of the host, and
  no × in local mode, were rejected.

## The Claude Login

While `claude` is signed out, the composer's place says "Sign in to Claude"
and "Run claude /login in a terminal, then try again.", with **Try again**.
Try again asks the host to check the login again. A login that ended fails
its turn with the error code `no-login`.

While the host reports `claude` as missing, the composer's place says
"Install Claude Code" and "Install or update it, then try again.", with
**Try again**. Try again asks the host to check again. Reason: the
signed-out hint would be wrong when no usable `claude` exists.

Decision: the runner asks `claude` for its login state, and the reader signs
in with `claude /login`. A start with no check, a control where the reader
says that `claude` is signed in, and an in-app `claude auth login` were
rejected. Comparable apps also ask `claude` for its state and never read the
login.

## Start Places

The draft of the Agent tab offers the three
[start places](./agent-sessions.md#start-places): **Local checkout**, **New
worktree** and **Cloud**. The picker stands under the composer, and its menu
opens above it. The draft's body says where Claude works:

| Place          | The draft says                                                         |
| -------------- | ---------------------------------------------------------------------- |
| Local checkout | "Claude works on {branch} in this checkout."                           |
| New worktree   | "Claude works on a new branch from {start branch}, in its own folder." |
| Cloud          | "Claude works on a new agent branch from {branch}."                    |

### New Worktree

New worktree makes a new branch and a worktree for it, and the first message
starts the session there. The branch starts at the selected start branch on
`origin`.

- The branch name is a slug of the first words of the first message: at most
  40 characters, cut at a word end, with lowercase ASCII letters, digits and
  hyphens only. When the start branch's name has a first path segment, such as
  `calummoore/`, the name starts with it. A taken name gets a numeric suffix.
  The name needs no network and no sign-in.
- The worktree is a folder of that branch under the app's own data folder,
  under the repository's name.
- A setup step installs the dependencies with the package manager of the
  lockfile. Then the shell starts the host of the new worktree, and the app
  opens it.
- While setup runs, the log says "Preparing the worktree…" with the steps
  "Created the branch {name}", "Installing dependencies" and "Starting Mokly".
  The stage keeps the screens of the start checkout, dimmed, with "Screens of
  {branch} until the new worktree starts".
- A failed setup says "Setup failed" with its output. The worktree stays.

### Cloud

Cloud makes an agent branch of the matched project from the checkout's branch
on GitHub, through the [agent branch route](./agent-sessions-routes.md), and
opens that branch in the app. The picker offers Cloud only when that start
can succeed. Otherwise it disables Cloud with one reason line, the first of
these that applies:

| When                                                                          | The line says                                |
| ----------------------------------------------------------------------------- | -------------------------------------------- |
| The app is signed out                                                         | "Sign in to use Cloud"                       |
| No project matches, by the [match rule](./desktop-local-mode.md#the-switcher) | "Create a project to use Cloud"              |
| The project read's `canStartAgents` is false                                  | "Ask an owner or admin to make you a member" |
| The project read's `repositoryConnected` is false                             | "Connect this repository to use Cloud"       |
| The reader has no connected GitHub account                                    | "Connect GitHub to use Cloud"                |
| The API cannot use the reader's GitHub token                                  | "Sign in with GitHub again to use Cloud"     |
| The project's plan allows no agent branch                                     | "Upgrade to Team to use Cloud"               |
| The checkout's branch is not on GitHub                                        | "Push this branch to use Cloud"              |

Decision: Cloud is disabled with its reason, rather than offered with a
refusal after the press, because the panel never offers a start that must
fail. The rights are those of [Roles](./agent-sessions.md#roles) and
[Limits](./agent-sessions.md#limits).

In a deployment where agent branches or their sandboxes are off, the picker
shows no Cloud row. That is a deployment whose
[configuration answer](./rest-api-surface.md#configuration-answer) says
`agentLogins: false`, or does not say `branchSandboxes: true`. Decision: no
row, rather than a reason line, because the reader cannot fix it.

When the checkout's branch has commits that are not pushed, the picker says
"{n} commits aren’t pushed. Cloud starts from the pushed commit."
