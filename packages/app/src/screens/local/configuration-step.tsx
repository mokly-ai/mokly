import { Action } from "../../components/action";
import { writeFailure } from "../../components/write-failure";
import type { AddAttempt, AddStep } from "../../local/add-flow";
import type { AddFlow } from "../../viewer/local/repositories-panel";
import {
  chooseConfigPath,
  configPathChoice,
  customConfigPathValue,
  editConfigPath,
  heldConfigPath,
} from "../account/config-path";
import type { ConfigPathState } from "../account/config-path";
import { ConfigPathField } from "../account/config-path-field";

/** The cause above Open when the app could not save the repository. */
const addRefused = "Mokly couldn’t add this repository.";

/** Config path's error while it holds a path that the checkout does not track. */
const untracked =
  "Choose a mokly.config.json that Git tracks in this checkout.";

/**
 * Choose another folder, which opens the folder dialog again: secondary
 * beside a step's own action, and primary where it is the one way on.
 */
export function AnotherFolder({
  flow,
  tone = "secondary",
}: {
  flow: AddFlow;
  tone?: "primary" | "secondary";
}) {
  return (
    <Action
      label="Choose another folder"
      tone={tone}
      block
      onPress={flow.chooseFolder}
      write={{ working: flow.working.choose, sendable: true }}
      operation="Choosing a folder"
      testID="local-choose-another"
    />
  );
}

/** Open while the read runs: the select's wait, and nothing to send. */
export function ReadingConfiguration({ flow }: { flow: AddFlow }) {
  return (
    <>
      <ConfigPathField
        found={[]}
        choice={undefined}
        custom=""
        reading
        onChoose={() => undefined}
        onChange={() => undefined}
        disabled={false}
      />
      <div className="fo-account-actions">
        <Action
          label="Open"
          tone="primary"
          block
          disabled
          testID="local-open-configuration"
        />
        <AnotherFolder flow={flow} />
      </div>
    </>
  );
}

/**
 * The configuration to open, in the Config path select of the cloud's
 * create-project step: every path the folder holds, then Custom path with
 * its field. The select's state is the step's `field`, so each step keeps
 * its own, and each choice and edit goes to the step through `onChoose`.
 * Open adds the repository with the path that the select or the Custom path
 * field holds, and waits while the add runs. When the app could not save the
 * repository, the cause stands above Open, which adds it again. The app's own
 * bridge answered, not Mokly, so the fragment discloses no reference. While
 * the select or the field holds a path that the checkout does not track, that
 * control says so.
 */
export function ConfigurationChoice({
  step,
  onChoose,
  flow,
}: {
  step: Extract<AddStep, { kind: "configurations" }>;
  onChoose: (field: ConfigPathState) => void;
  flow: AddFlow;
}) {
  const { field, configurations, refusal } = step;
  const held = heldConfigPath(field);
  const notTracked = refusal?.kind === "untracked" && refusal.path === held;
  const attempt: AddAttempt = {
    folder: step.folder,
    repositoryFolder: step.repositoryFolder,
    configurations,
    field,
    configPath: held,
  };
  const open = (
    <Action
      label="Open"
      tone="primary"
      block
      onPress={() => flow.add(attempt)}
      write={{ working: flow.working.add, sendable: held !== "" }}
      operation="Adding the repository"
      testID="local-open-configuration"
    />
  );
  return (
    <>
      <ConfigPathField
        found={configurations}
        choice={configPathChoice(field)}
        custom={customConfigPathValue(field)}
        reading={false}
        onChoose={(choice) => onChoose(chooseConfigPath(field, choice))}
        onChange={(value) => onChoose(editConfigPath(field, value))}
        disabled={flow.working.add}
        error={notTracked ? untracked : undefined}
      />
      <div className="fo-account-actions">
        {writeFailure(
          refusal?.kind === "unsaved" ? addRefused : undefined,
          undefined,
          open,
        )}
        <AnotherFolder flow={flow} />
      </div>
    </>
  );
}
