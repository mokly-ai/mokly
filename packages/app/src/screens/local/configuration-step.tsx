import { Action } from "../../components/action";
import { writeFailure } from "../../components/write-failure";
import type { AddAttempt, AddStep } from "../../local/add-flow";
import type { AddFlow } from "../../viewer/local/repositories-panel";
import { defaultConfigPath } from "../account/config-path";
import { ConfigPathField } from "../account/config-path-field";

/** The cause above Open when the app could not save the repository. */
const addRefused = "Mokly couldn’t add this repository.";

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

/** Open while the read runs: the field's default, and nothing to send. */
export function ReadingConfiguration({ flow }: { flow: AddFlow }) {
  return (
    <>
      <ConfigPathField
        value={defaultConfigPath}
        found={[]}
        selected={undefined}
        reading
        onChange={() => undefined}
        onFocus={() => undefined}
        onBlur={() => undefined}
        onPick={() => undefined}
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
 * The configuration to open, in the Config path field of the cloud's
 * create-project step: the chosen path, with every path the folder holds
 * offered beneath it. The field's value is the step's `chosen` path, so each
 * step keeps its own, and each edit goes to the step through `onChoose`.
 * Open adds the repository with the path the field holds, and waits while
 * the add runs. When the app could not save the repository, the cause stands
 * above Open, which adds it again. The app's own bridge answered, not Mokly,
 * so the fragment discloses no reference.
 */
export function ConfigurationChoice({
  step,
  onChoose,
  flow,
}: {
  step: Extract<AddStep, { kind: "configurations" }>;
  onChoose: (chosen: string) => void;
  flow: AddFlow;
}) {
  const value = step.chosen;
  const held = value.trim();
  const attempt: AddAttempt = {
    folder: step.folder,
    repositoryFolder: step.repositoryFolder,
    name: step.name,
    configurations: step.configurations,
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
        value={value}
        found={step.configurations.length < 2 ? [] : step.configurations}
        selected={step.configurations.find((path) => path === held)}
        reading={false}
        onChange={onChoose}
        onFocus={() => undefined}
        onBlur={() => undefined}
        onPick={onChoose}
        disabled={flow.working.add}
      />
      <div className="fo-account-actions">
        {writeFailure(step.refused ? addRefused : undefined, undefined, open)}
        <AnotherFolder flow={flow} />
      </div>
    </>
  );
}
