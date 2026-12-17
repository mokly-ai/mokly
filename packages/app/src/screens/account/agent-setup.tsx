import { Action } from "../../components/action";
import { useClipboardCopy } from "../../components/clipboard";
import { TextBar } from "../../components/placeholders";
import { writeFailure } from "../../components/write-failure";

import { defaultConfigPath } from "./config-path";
import { projectSetupPrompt } from "./setup-prompt";
import type { SetupPrompt } from "./setup-prompt";

/** The id that names the section after its heading. */
const titleId = "agent-setup-title";

/**
 * The prompt while the project is read: one bar a line, each as wide against
 * the longest line as the line is, hidden from assistive technology. The
 * command names no config path until the read gives it, so the bars follow
 * the guide's own prompt.
 */
function PromptWait({ prompt }: { prompt: SetupPrompt }) {
  const lines = projectSetupPrompt(prompt, defaultConfigPath).split("\n");
  const longest = Math.max(...lines.map((line) => line.length));
  return (
    <>
      <div className="fo-agent-prompt" aria-hidden="true">
        {lines.map((line, index) => (
          <TextBar
            key={index}
            width={`${Math.round((line.length / longest) * 100)}%`}
          />
        ))}
      </div>
      <Action label="Copy prompt" block disabled />
    </>
  );
}

/**
 * The prompt and Copy prompt, which copies the prompt as it shows. A browser
 * that refuses leaves the prompt on screen and says how to copy it by hand;
 * nothing was sent, so there is no reference, and the control keeps its
 * label.
 */
function PromptToCopy({ text }: { text: string }) {
  const { copied, copy } = useClipboardCopy(text);
  return (
    <>
      <pre className="fo-agent-prompt">
        <code>{text}</code>
      </pre>
      {writeFailure(
        copied === false
          ? "Copying didn’t work here. Select the prompt above and copy it."
          : undefined,
        undefined,
        <Action
          label={copied === true ? "Copied" : "Copy prompt"}
          block
          onPress={copy}
          testID="copy-prompt"
        />,
      )}
    </>
  );
}

/**
 * Set up with an agent, beneath Open project on the finished project: the
 * setup prompt of the package guide with the project's config path in its
 * `init` command, and Copy prompt. The prompt shows when the read gives the
 * config path; until then it waits as bars and Copy prompt draws itself
 * disabled. The page shows no other terminal command. No screen renders this
 * section yet.
 */
export function AgentSetup({
  prompt,
  configPath,
}: {
  /** The setup prompt of the package guide. */
  prompt: SetupPrompt;
  /** The project's config path, once the project's read gives it. */
  configPath: string | undefined;
}) {
  return (
    <section className="fo-agent-setup" aria-labelledby={titleId}>
      <h2 className="fo-agent-setup-title" id={titleId}>
        Set up with an agent
      </h2>
      {configPath === undefined ? (
        <PromptWait prompt={prompt} />
      ) : (
        <PromptToCopy text={projectSetupPrompt(prompt, configPath)} />
      )}
    </section>
  );
}
