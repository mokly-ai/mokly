import { runInNewContext } from "node:vm";

type Outputs = Readonly<Record<string, string>>;

/** The identity, condition, and shell inputs of a workflow step. */
export interface ConditionStep {
  id?: string;
  name?: string;
  if?: string;
  env?: Outputs;
  run?: string;
}

/** The parts of a workflow job that the trust checks read. */
export interface ConditionJob {
  if?: string;
  environment?: unknown;
  permissions?: Readonly<Record<string, string>>;
  needs?: readonly string[];
  steps?: readonly ConditionStep[];
}

/** The event and repository against which a job condition is evaluated. */
export interface ConditionContext {
  eventName: string;
  event: unknown;
  repository: string;
  /** The repository variables; a workflow of the public copy reads none. */
  vars?: Readonly<Record<string, string>>;
  /** The outputs of each needed job; `action` is `deploy` unless given. */
  outputs?: Outputs;
  /** Outputs for individual needed jobs when they differ. */
  needsOutputs?: Readonly<Record<string, Outputs>>;
}

/**
 * Whether the `if:` condition of a job lets it start for the event. Every
 * job that the job needs succeeded and set each output that it names.
 */
export function permitted(
  job: ConditionJob,
  context: ConditionContext,
): boolean {
  return evaluateCondition(job.if, context);
}

/** The steps admitted in order when every admitted step succeeds. */
export function permittedSteps(
  job: ConditionJob,
  context: ConditionContext,
  outputsByStep: Readonly<Record<string, Outputs>>,
): ConditionStep[] {
  const admitted: ConditionStep[] = [];
  const steps = new Map<string, Outputs>();
  for (const step of job.steps ?? []) {
    if (!evaluateCondition(step.if, context, steps)) continue;
    admitted.push(step);
    if (step.id) steps.set(step.id, outputsByStep[step.id] ?? {});
  }
  return admitted;
}

function evaluateCondition(
  condition: string | undefined,
  context: ConditionContext,
  steps: ReadonlyMap<string, Outputs> = new Map(),
): boolean {
  const source = (condition ?? "true")
    .replace(/^\$\{\{\s*|\s*\}\}$/gu, "")
    .replaceAll(
      "github.event.pull_request.labels.*.name",
      "github.event.pull_request.labels.map(label => label.name)",
    )
    .replace(/\b(needs|steps)\.([\w-]+)/gu, '$1["$2"]');
  const outputs = new Proxy<Record<string, string>>(
    { action: "deploy", ...context.outputs },
    { get: (known, name: string) => known[name] ?? "true" },
  );
  const needs = new Proxy(
    {},
    {
      get: (_, name: string) => ({
        result: "success",
        outputs: context.needsOutputs?.[name] ?? outputs,
      }),
    },
  );
  return Boolean(
    runInNewContext(source, {
      always: () => true,
      contains: (value: string, part: string) => value.includes(part),
      github: {
        event: context.event,
        event_name: context.eventName,
        ref:
          context.eventName === "pull_request" ||
          context.eventName === "pull_request_target"
            ? "refs/pull/37/merge"
            : "refs/heads/main",
        repository: context.repository,
      },
      join: (values: string[], separator: string) => values.join(separator),
      needs,
      steps: new Proxy(
        {},
        {
          get: (_, id: string) => ({ outputs: steps.get(id) ?? {} }),
        },
      ),
      startsWith: (value: string, prefix: string) => value.startsWith(prefix),
      vars: context.vars ?? {},
    }),
  );
}

/** Whether a job holds a secret, an environment, or a write permission. */
export function privileged(job: ConditionJob): boolean {
  return (
    /secrets\./u.test(JSON.stringify(job)) ||
    Boolean(job.environment) ||
    Object.values(job.permissions ?? {}).includes("write")
  );
}

interface PullRequestEvent {
  repository: { full_name: string };
  pull_request: {
    number: number;
    head: { sha: string; ref: string; repo: { full_name: string } };
  };
}

/**
 * The `workflow_run` event of a completed, successful `pull_request` run of
 * the named workflow for the pull request of `event`.
 */
export function workflowRunEvent(event: PullRequestEvent, workflow: string) {
  const { head, number } = event.pull_request;
  return {
    repository: event.repository,
    workflow_run: {
      name: workflow,
      event: "pull_request",
      status: "completed",
      conclusion: "success",
      head_sha: head.sha,
      head_branch: head.ref,
      head_repository: { full_name: head.repo.full_name },
      // GitHub lists no pull request for the run of a fork.
      pull_requests:
        head.repo.full_name === event.repository.full_name ? [{ number }] : [],
    },
  };
}
