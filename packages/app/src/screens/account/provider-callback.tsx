import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { asApiError, unexpectedError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import type { SessionIssued } from "../../api/types";
import { Action } from "../../components/action";
import { ErrorDetails } from "../../components/error-details";
import { StateMessage } from "../../components/page-parts";
import { StatePlaceholder } from "../../components/placeholders";
import { replaceAddress } from "../../navigation/address";
import { signInPath } from "../../navigation/paths";
import { validateReturnTo } from "../../navigation/return-to";
import { useSession } from "../../session/context";

/**
 * The parts that the GitHub and Google callback landings share: each takes its
 * provider's return once, waits for the session read, posts one callback, and
 * draws its recovery as the shared error state.
 */

/** What a landing that did not complete says, and its one way on. */
export interface CallbackRecovery {
  title: string;
  /** The one line beneath the title, where the title is not the whole message. */
  line?: string;
  action: string;
  href: string;
}

/** Recovery when a provider sign-in would make a new account while they are closed. */
export const signUpsClosedRecovery: CallbackRecovery = {
  title: "New accounts are closed for now",
  action: "Back to sign in",
  href: signInPath,
};

/** The title of a landing whose session read failed. */
export const sessionReadFailedTitle = "Mokly couldn’t load";

/**
 * The landing's attempt, taken once from an effect rather than a render,
 * because a render can be repeated or discarded while the captured input and
 * the stored flow cannot. Nothing is drawn until it is taken.
 */
export function useCallbackAttempt<Attempt>(
  take: () => Attempt,
): Attempt | undefined {
  const [attempt, setAttempt] = useState<Attempt | undefined>();
  const taken = useRef(false);
  const takeOnce = useRef(take);
  useEffect(() => {
    if (taken.current) return;
    taken.current = true;
    setAttempt(takeOnce.current());
  }, []);
  return attempt;
}

/**
 * Post the callback once, as soon as `exchange` is given: success adopts the
 * issued session and replaces the route with its validated `returnTo`. The
 * answer is the request's failure, if it failed.
 */
export function useCallbackExchange(
  exchange: (() => Promise<SessionIssued>) | undefined,
): ApiError | undefined {
  const router = useRouter();
  const { adopt } = useSession();
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || exchange === undefined) return;
    started.current = true;
    exchange()
      .then((issued) => {
        adopt(issued.session);
        replaceAddress(router, validateReturnTo(issued.returnTo));
      })
      .catch((caught: unknown) => {
        setError(asApiError(caught) ?? unexpectedError());
      });
  }, [adopt, exchange, router]);
  return error;
}

/**
 * The landing's wait: success replaces the route, so it waits as one state
 * card in its placeholder form, and its title, which does not name the
 * operation, leaves the card's title to name it.
 */
export function namedCard(name: ReactNode) {
  return <StatePlaceholder title={name} />;
}

/** A failed session read: the error state, its reference and Try again. */
export function SessionReadFailed({
  error,
  reload,
}: {
  error: ApiError;
  reload: () => Promise<void>;
}) {
  return (
    <StateMessage
      error
      announcement={sessionReadFailedTitle}
      details={<ErrorDetails reference={error.requestId} />}
      action={
        <Action
          label="Try again"
          tone="primary"
          icon="retry"
          onPress={reload}
        />
      }
    />
  );
}

/**
 * A recovery: the shared error state, whose hidden announcement is the title
 * unless a line says more, an API failure's reference in Details, then the
 * one action.
 */
export function RecoveryState({
  recovery,
  error,
}: {
  recovery: CallbackRecovery;
  error: ApiError | undefined;
}) {
  return (
    <>
      {recovery.line ? (
        <StateMessage
          error
          details={
            error ? <ErrorDetails reference={error.requestId} /> : undefined
          }
        >
          {recovery.line}
        </StateMessage>
      ) : (
        <StateMessage
          error
          announcement={recovery.title}
          details={
            error ? <ErrorDetails reference={error.requestId} /> : undefined
          }
        />
      )}
      <div className="fo-account-actions">
        <Action
          label={recovery.action}
          tone="primary"
          icon="retry"
          block
          href={recovery.href}
        />
      </div>
    </>
  );
}
