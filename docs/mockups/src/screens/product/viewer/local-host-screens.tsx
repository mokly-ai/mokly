import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { hostFailure, localCopy } from "../../../fixtures/local-mode";
import { Action, StateMessage } from "../page-parts";

import type { CheckoutShows } from "./local-pill";
import { LocalStagePage, localPath } from "./local-viewer";
import { StageCard, StageWait } from "./stage-card";

// status: "ahead" (local mode)

/**
 * A checkout's hidden `mokly` host while its screens are not live: the
 * stage's waiting card while the host starts, and one card with one way on
 * after it failed or when it cannot start. The pill says Starting or
 * Stopped.
 */

/** The host states' drawing. */
const hostPath = localPath + "/host";

const copy = localCopy.host;

/** The card's one action. */
function CardAction({
  instance,
  label,
  retry = true,
}: {
  instance: string;
  label: string;
  retry?: boolean;
}) {
  return (
    <Action
      instance={instance}
      label={label}
      tone="primary"
      size="md"
      {...(retry ? { icon: "retry" as const } : {})}
    />
  );
}

/** One host state's card, under the bar that says what the pill shows. */
function HostPage({
  viewport,
  name,
  shows,
  children,
}: {
  viewport: Viewport;
  /** The state's slug, or none for the drawing's own path. */
  name?: string;
  shows: CheckoutShows;
  children: ReactNode;
}) {
  return (
    <LocalStagePage
      viewport={viewport}
      screen={name === undefined ? hostPath : hostPath + "/" + name}
      shows={shows}
    >
      {children}
    </LocalStagePage>
  );
}

/** The host starts: the stage's waiting card names it. */
export function HostStartingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <HostPage viewport={viewport} shows="starting">
      <StageWait label={copy.starting} />
    </HostPage>
  );
}

/** The host failed to start, with its message and Try again. */
export function HostFailedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <HostPage viewport={viewport} name="failed" shows="failed">
      <StageCard>
        <StateMessage
          title={copy.failed}
          error
          action={<CardAction instance="local-host-retry" label={copy.retry} />}
        >
          <code className="mono-value">{hostFailure}</code>
        </StateMessage>
      </StageCard>
    </HostPage>
  );
}

/** The checkout has no Mokly CLI in its own dependencies. */
export function HostMissingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <HostPage viewport={viewport} name="cli-missing" shows="stopped">
      <StageCard>
        <StateMessage
          title={copy.missing}
          icon="problem"
          action={<CardAction instance="local-host-retry" label={copy.retry} />}
        >
          {copy.missingDetail}
        </StateMessage>
      </StageCard>
    </HostPage>
  );
}

/** The checkout's Mokly CLI is older than the app's floor. */
export function HostOldScreen({ viewport }: { viewport: Viewport }) {
  return (
    <HostPage viewport={viewport} name="cli-old" shows="stopped">
      <StageCard>
        <StateMessage
          title={copy.old}
          icon="problem"
          action={<CardAction instance="local-host-retry" label={copy.retry} />}
        >
          {copy.oldDetail}
        </StateMessage>
      </StageCard>
    </HostPage>
  );
}

/** The checkout's Mokly CLI speaks a host version newer than the app knows. */
export function HostNewScreen({ viewport }: { viewport: Viewport }) {
  return (
    <HostPage viewport={viewport} name="cli-new" shows="stopped">
      <StageCard>
        <StateMessage
          title={copy.new}
          icon="problem"
          action={
            <CardAction
              instance="local-host-update"
              label={copy.update}
              retry={false}
            />
          }
        >
          {copy.newDetail}
        </StateMessage>
      </StageCard>
    </HostPage>
  );
}
