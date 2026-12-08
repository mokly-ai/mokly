import { useCallback } from "react";

import type { AgentPool } from "../../api/types";
import { Action } from "../../components/action";
import { Field } from "../../components/field";
import { formFailure } from "../../components/form-failure";
import { saveOverageLimit } from "../../data/billing";
import { useDraft } from "../dirty";
import { draftKey } from "../drafts";
import { nothingToDo, useWrite } from "../write";

import {
  limitDollars,
  limitHelper,
  poolCopy,
  typedLimit,
} from "./billing-pool-facts";

/**
 * The limit an owner sets on Team's overage, in its own form, because it
 * writes without the plan's Manage billing. The field is a settings draft of
 * the workspace, so the unsaved-work question covers it as it covers every
 * other settings field.
 *
 * Save limit sends only a whole number of US dollars in the write's range
 * that differs from the saved limit. While its write runs, the control reads
 * its working word and the field keeps the typed limit, disabled. A refusal
 * that the same request could overcome stands above the control, which reads
 * Try again. The write answers the pool it stored, which `onSaved` puts into
 * the billing read, so the field and the facts settle to what was stored.
 */
export function OverageLimitForm({
  workspaceId,
  pool,
  onSaved,
}: {
  workspaceId: string;
  pool: AgentPool;
  onSaved: (pool: AgentPool) => void;
}) {
  const saved = limitDollars(pool);
  const [text, setText] = useDraft(
    draftKey("billing", workspaceId, "overage-limit"),
    saved,
  );
  const typed = typedLimit(text);
  const limit = useWrite(
    nothingToDo,
    typed !== undefined && String(typed) !== saved,
  );
  const save = useCallback(
    () =>
      limit.run(async () => {
        if (typed === undefined) return;
        onSaved(await saveOverageLimit(workspaceId, typed));
      }),
    [limit, onSaved, typed, workspaceId],
  );
  const failure = formFailure(limit, { "validation-failed": "limit" });
  return (
    <div className="fo-form">
      <Field
        label={poolCopy.limit}
        name="overage-limit"
        type="text"
        value={text}
        onChange={setText}
        helper={limitHelper(pool)}
        disabled={limit.working}
        error={failure.on("limit")}
      />
      {failure.around(
        <div>
          <Action
            label={failure.label("Save limit", "Saving…")}
            tone="secondary"
            size="md"
            write={limit}
            operation="Saving the overage limit"
            onPress={() => void save()}
            testID="save-limit"
          />
        </div>,
      )}
    </div>
  );
}
