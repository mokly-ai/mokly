import { failureReference } from "../../../fixtures/product-states";
import { Action, StateMessage } from "../page-parts";

/**
 * The states an operator read ends in when it brings no record: a read that
 * failed, and a record Mokly does not know.
 */

/** A read that failed: what failed, Try again, and the reference. */
export function ReadFailed({ title, retry }: { title: string; retry: string }) {
  return (
    <StateMessage
      title={title}
      error
      reference={failureReference}
      action={
        <Action
          label="Try again"
          to={retry}
          tone="primary"
          size="md"
          icon="retry"
        />
      }
    />
  );
}

/**
 * A record Mokly does not know, because it never existed or was deleted: the
 * unavailable state the viewer's stage draws for a build or a publication,
 * with the way back to the list as its one action, and the reference.
 */
export function RecordUnavailable({
  title,
  back,
}: {
  title: string;
  back: { to: string; label: string };
}) {
  return (
    <StateMessage
      title={title}
      error
      reference={failureReference}
      action={
        <Action label={back.label} to={back.to} tone="primary" size="md" />
      }
    />
  );
}
