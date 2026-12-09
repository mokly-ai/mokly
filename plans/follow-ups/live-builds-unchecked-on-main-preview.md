# Live builds unchecked on main-preview

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-04, from the unchecked post-merge task of the plan of the branch `calummoore/live-channel-foundation-implementation-n1hi` (the live channel foundation), which its pull request deletes.
- **Location:** None.
- **Reason:** The check needs the merged change deployed to `main-preview`, which runs two API replicas and real builds.

- **Terms:**
  - **Live channel:** the project WebSocket at `GET /v1/live/projects/{projectId}` on the API origin. `docs/protocol/cloud/live-channel.md` defines it.
  - **Build card:** the panel of the Mokly Cloud app that shows a build's state, steps, output and actions, in `packages/app/src/viewer/build-card.tsx`.
- **Background:**
  - The build card reads the build again on each `build` or `build-log` notice of its project. With an open socket it polls every 30 seconds. Without one it polls every 3 seconds (`docs/protocol/cloud/viewer-builds.md`).
  - Database triggers send the notices on commit, and a Postgres relay passes them to every API replica, so a build on one replica reaches a socket on another.
  - Before the merge, a local smoke test with two API replicas on one Postgres passed: notices caused a read within 1 to 8 ms, and with the socket blocked the card polled every 2.98 to 3.01 seconds. No stable environment ran it.
  - A PR preview runs the images of its pull request with the chart of `main`, because the credentialed preview release, the job `release` of `.github/workflows/preview.yml`, checks out trusted `main`. A PR preview also runs one API replica. So only main-preview, after the merge, can show a change of the chart or of two API replicas.
  - The deployment smoke check, `infra/scripts/smoke.py`, runs after every rollout. Cal chose option D of decision 217 of the Mokly Connect plan on 2026-12-08. Since then, it sends a connect exchange and a link upgrade, and main-preview also probes the internal connect route of each API pod before production. No check reaches the live channel.
- **Task:** On `main-preview`, publish a branch, and watch its build card in a browser with the developer tools open. Then block the socket and publish again.
- **Impact if no action:** A problem that only the stable setup shows, such as the GCE `api-live` backend, Cloudflare in front of the API, or the 3,600-second socket timeout, stays unknown until users meet it.
- **Needs:** The merged change deployed to `main-preview`, and a member account of a project there with a branch that builds.
- **Related:** `plans/follow-ups/gateway-streams-unchecked-through-cloudflare.md`, the same path through Cloudflare and the GCE load balancer for the long answers of the model gateway: both checks can run in one session on `main-preview`.
- **Done when:** The steps and output of a build show without a 3-second wait while the socket is open, the WebSocket upgrade returns 101, and a blocked socket falls back to the 3-second poll.
