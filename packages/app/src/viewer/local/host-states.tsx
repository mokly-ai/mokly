import { useCallback, useEffect, useRef, useState } from "react";

import { Action } from "../../components/action";
import { StateMessage } from "../../components/page-parts";
import type { HostStage } from "../../local/host-view";
import { StageCard, StageWait } from "../stage-card";

/**
 * A bridge call that a card's action sends: its control waits while the call
 * runs, as the write-in-progress composition says, and a second press sends
 * nothing.
 */
export function useBridgeCall(call: () => Promise<unknown>) {
  const [working, setWorking] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = useCallback(() => {
    if (running.current) return;
    running.current = true;
    setWorking(true);
    void call()
      .catch(() => undefined)
      .finally(() => {
        running.current = false;
        if (mounted.current) setWorking(false);
      });
  }, [call]);
  return { working, run };
}

/** What the cards' actions do: start the host again, or check for updates. */
export interface HostActions {
  retry: () => Promise<unknown>;
  checkForUpdates: () => Promise<unknown>;
}

/** Try again, which checks the CLI again and starts the host. */
function RetryAction({ actions }: { actions: HostActions }) {
  const call = useBridgeCall(actions.retry);
  return (
    <Action
      label="Try again"
      tone="primary"
      size="md"
      icon="retry"
      onPress={call.run}
      write={{ working: call.working, sendable: true }}
      operation="Starting Mokly"
      testID="local-host-retry"
    />
  );
}

/** Check for updates, which asks the app for its own update. */
function UpdateAction({ actions }: { actions: HostActions }) {
  const call = useBridgeCall(actions.checkForUpdates);
  return (
    <Action
      label="Check for updates"
      tone="primary"
      size="md"
      onPress={call.run}
      write={{ working: call.working, sendable: true }}
      operation="Checking for updates"
      testID="local-host-update"
    />
  );
}

/**
 * The stage's card while a checkout's screens are not live: the waiting card
 * while the host starts, the Failed card with the host's message, and one
 * card for each state of the checkout's CLI, each with its one way on.
 */
export function HostStateCard({
  stage,
  actions,
}: {
  stage: Exclude<HostStage, { kind: "ready" }>;
  actions: HostActions;
}) {
  switch (stage.kind) {
    case "starting":
      return <StageWait label="Starting Mokly" />;
    case "failed":
      return (
        <StageCard>
          <StateMessage
            title="Mokly couldn’t start"
            error
            action={<RetryAction actions={actions} />}
          >
            {stage.message === null ? undefined : (
              <code className="mono-value">{stage.message}</code>
            )}
          </StateMessage>
        </StageCard>
      );
    case "cli-missing":
      return (
        <StageCard>
          <StateMessage
            title="Install Mokly in this checkout"
            icon="problem"
            action={<RetryAction actions={actions} />}
          >
            Run npm install in this checkout, then try again.
          </StateMessage>
        </StageCard>
      );
    case "cli-old":
      return (
        <StageCard>
          <StateMessage
            title="Update Mokly in this checkout"
            icon="problem"
            action={<RetryAction actions={actions} />}
          >
            {`This app needs @mokly/mokly ${stage.floor} or later. This checkout has ${stage.version}.`}
          </StateMessage>
        </StageCard>
      );
    case "cli-new":
      return (
        <StageCard>
          <StateMessage
            title="Update the Mokly app"
            icon="problem"
            action={<UpdateAction actions={actions} />}
          >
            {`This checkout has @mokly/mokly ${stage.version}, which needs a newer app.`}
          </StateMessage>
        </StageCard>
      );
  }
}
