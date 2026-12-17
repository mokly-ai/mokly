import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import { copyRefused } from "../../../fixtures/api-keys";
import { projectSetupPrompt } from "../../../fixtures/setup-prompt";
import { Action } from "../page-parts";
import { TextBar } from "../placeholders";

/** The section's heading, which names it for screen readers too. */
const titleId = "agent-setup-title";

/**
 * Set up with an agent, beneath Open project on the finished project: the
 * setup prompt of the package guide, whose command names the project's config
 * path, and Copy prompt. The prompt shows when the read gives the config path.
 * While the project is read, the section keeps its heading, the prompt's frame
 * holds a bar for each of its lines, and Copy prompt, whose label is known,
 * draws itself disabled. A browser that refuses the copy leaves the prompt on
 * screen: the write failure says above Copy prompt how to copy it by hand, the
 * control keeps its label, and nothing was sent, so there is no reference.
 */
export function AgentSetup(
  props: { configPath: string; refused?: boolean } | { waiting: true },
) {
  const waiting = "waiting" in props;
  const prompt = projectSetupPrompt(
    waiting ? "mokly.config.json" : props.configPath,
  );
  const lines = prompt.split("\n");
  const longest = Math.max(...lines.map((line) => line.length));
  const copy = <Action label="Copy prompt" disabled={waiting} block />;
  return (
    <section className="fo-agent-setup" aria-labelledby={titleId}>
      <h2 className="fo-agent-setup-title" id={titleId}>
        Set up with an agent
      </h2>
      {waiting ? (
        <div className="fo-agent-prompt" aria-hidden="true">
          {lines.map((line, index) => (
            <TextBar
              key={index}
              width={`${Math.round((line.length / longest) * 100)}%`}
            />
          ))}
        </div>
      ) : (
        <pre className="fo-agent-prompt">
          <code>{prompt}</code>
        </pre>
      )}
      {!waiting && props.refused ? (
        <WriteFailure
          moklyInstance="copy-prompt-failure"
          cause={copyRefused.prompt}
          control={copy}
        />
      ) : (
        copy
      )}
    </section>
  );
}
