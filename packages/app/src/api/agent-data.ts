import { isFields, isList, isOneOf, isText } from "./data-checks";
import type { Every } from "./data-checks";
import type { components } from "./generated/schema";

type Schemas = components["schemas"];
type AgentBranch = Schemas["AgentBranch"];
type Actor = Schemas["AgentSessionActor"];
type PullRequest = Schemas["AgentBranchPullRequest"];
type Sandbox = Schemas["AgentBranchSandbox"];
type Step = NonNullable<Sandbox["step"]>;
type ServeState = NonNullable<Schemas["AgentBranchSandboxLink"]["serve"]>;
type BusyAgentBranch = Schemas["BusyAgentBranch"];
type BusyAgentSession = BusyAgentBranch["session"];

const sandboxStateValues = [
  "starting",
  "running",
  "paused",
  "lost",
] as const satisfies readonly Sandbox["state"][];
const sandboxStates: Every<Sandbox["state"], typeof sandboxStateValues> =
  sandboxStateValues;

const stepValues = [
  "cloning",
  "starting-screens",
  "installing",
] as const satisfies readonly Step[];
const steps: Every<Step, typeof stepValues> = stepValues;

const serveValues = [
  "starting",
  "ready",
  "stopped",
] as const satisfies readonly ServeState[];
const serveStates: Every<ServeState, typeof serveValues> = serveValues;

const pullStateValues = [
  "open",
  "closed",
  "merged",
] as const satisfies readonly PullRequest["state"][];
const pullStates: Every<PullRequest["state"], typeof pullStateValues> =
  pullStateValues;

const agentValues = [
  "claude",
] as const satisfies readonly BusyAgentSession["agent"][];
const agents: Every<BusyAgentSession["agent"], typeof agentValues> =
  agentValues;

const activityValues = [
  "idle",
  "waiting",
  "running",
  "stopping",
] as const satisfies readonly BusyAgentSession["activity"][];
const activities: Every<BusyAgentSession["activity"], typeof activityValues> =
  activityValues;

/** An RFC 3339 time, as every time the API sends is. */
function isTime(value: unknown): value is string {
  return isText(value) && Number.isFinite(Date.parse(value));
}

/** A whole number of at least `least`. */
function isCount(value: unknown, least: number): value is number {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value >= least
  );
}

function actor(value: unknown): Actor | undefined {
  if (!isFields(value)) return undefined;
  const { id, name } = value;
  return isText(id) && typeof name === "string" ? { id, name } : undefined;
}

/** The branch's pull request, null when it has none, or undefined when malformed. */
function pullRequest(value: unknown): PullRequest | null | undefined {
  if (value === null) return null;
  if (!isFields(value)) return undefined;
  const { number, state, url } = value;
  return isCount(number, 1) && isOneOf(pullStates, state) && isText(url)
    ? { number, state, url }
    : undefined;
}

function sandboxLink(value: unknown): Sandbox["link"] | undefined {
  if (value === null) return null;
  if (!isFields(value)) return undefined;
  const { id, online, serve } = value;
  return isText(id) &&
    typeof online === "boolean" &&
    (serve === null || isOneOf(serveStates, serve))
    ? { id, online, serve }
    : undefined;
}

function sandbox(value: unknown): Sandbox | undefined {
  if (!isFields(value)) return undefined;
  const { state, step } = value;
  const link = sandboxLink(value.link);
  if (!isOneOf(sandboxStates, state) || link === undefined) return undefined;
  return step === null || isOneOf(steps, step)
    ? { state, step, link }
    : undefined;
}

/** An agent branch read with only its own fields, or undefined when a value has another type. */
function agentBranch(value: unknown): AgentBranch | undefined {
  if (!isFields(value)) return undefined;
  const {
    id,
    projectId,
    name,
    startBranch,
    adopted,
    createdAt,
    commits,
    onGitHub,
  } = value;
  const creator = actor(value.creator);
  const pull = pullRequest(value.pullRequest);
  const state = sandbox(value.sandbox);
  return isText(id) &&
    isText(projectId) &&
    isText(name) &&
    isText(startBranch) &&
    typeof adopted === "boolean" &&
    creator !== undefined &&
    isTime(createdAt) &&
    isCount(commits, 0) &&
    typeof onGitHub === "boolean" &&
    pull !== undefined &&
    state !== undefined
    ? {
        id,
        projectId,
        name,
        startBranch,
        adopted,
        creator,
        createdAt,
        commits,
        onGitHub,
        pullRequest: pull,
        sandbox: state,
      }
    : undefined;
}

/** The session in a busy branch row, or undefined when a value has another type. */
function busyAgentSession(value: unknown): BusyAgentSession | undefined {
  if (!isFields(value)) return undefined;
  const { id, projectId, agentBranchId, branch, title, agent } = value;
  const { createdAt, lastSequence, hidden, activity, credits } = value;
  const starter = actor(value.starter);
  return isText(id) &&
    isText(projectId) &&
    isText(agentBranchId) &&
    isText(branch) &&
    (title === null || typeof title === "string") &&
    isOneOf(agents, agent) &&
    starter !== undefined &&
    isTime(createdAt) &&
    isCount(lastSequence, 0) &&
    typeof hidden === "boolean" &&
    isOneOf(activities, activity) &&
    credits === null
    ? {
        id,
        projectId,
        agentBranchId,
        branch,
        title,
        agent,
        starter,
        createdAt,
        lastSequence,
        hidden,
        activity,
        credits,
      }
    : undefined;
}

/**
 * The busy branches of an `agent-sandbox-limit` refusal, or undefined when
 * any row has another type, so no screen lists a row it cannot read.
 */
export function busyAgentBranches(
  value: unknown,
): BusyAgentBranch[] | undefined {
  if (!isList(value)) return undefined;
  const rows: BusyAgentBranch[] = [];
  for (const row of value) {
    if (!isFields(row)) return undefined;
    const branch = agentBranch(row.branch);
    const session = busyAgentSession(row.session);
    if (branch === undefined || session === undefined) return undefined;
    rows.push({ branch, session });
  }
  return rows;
}
