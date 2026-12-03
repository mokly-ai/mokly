import { Action } from "../page-parts";

/**
 * The bar's actions that the fallback bar and the published slots share. Each
 * is the registered Button through `Action`, compact and on one line, with
 * the same instance key in both bars, so it stays the button that the
 * application draws. Each takes the catalogue entry it opens, which a
 * published slot leaves out, and `disabled` while the route reads the project.
 */
interface BarActionProps {
  /** The catalogue entry the action opens. A published slot opens none. */
  to?: string;
  disabled?: boolean;
}

/**
 * History: the quiet Button, with History's clock as its icon. A bar without
 * room for its label draws the clock alone, named and titled by the label.
 * A drawing draws both forms for the label rule in `viewer-bar.css` to show
 * one, so each form keeps its own instance key.
 */
export function HistoryTrigger({
  to,
  disabled = false,
  iconOnly = false,
}: BarActionProps & { iconOnly?: boolean }) {
  return (
    <Action
      instance={iconOnly ? "viewer-history-glyph" : "viewer-history"}
      label="History"
      icon="history"
      tone="quiet"
      size="sm"
      singleLine
      to={to}
      disabled={disabled}
      {...(iconOnly ? { iconOnly } : {})}
    />
  );
}

/**
 * Share: the signal fill where it is the screen's one primary action, and the
 * secondary tone where a panel, a sheet or a stage card owns that action.
 */
export function ShareTrigger({
  tone,
  to,
  disabled = false,
}: BarActionProps & { tone: "primary" | "secondary" }) {
  return (
    <Action
      instance="viewer-share"
      label="Share"
      tone={tone}
      size="sm"
      singleLine
      to={to}
      disabled={disabled}
    />
  );
}

/** The forms of the Agent control, each with its own instance key. */
const agentForms = {
  label: "viewer-agent",
  glyph: "viewer-agent-glyph",
  compact: "viewer-agent-compact",
} as const;

/**
 * Agent: the quiet Button with the agent's glyph, which opens the right
 * panel on the agents panel's tab, or the panel's sheet on that tab on a
 * phone. It only opens, because the right panel always shows, so it reports
 * itself pressed while the Agent tab shows, and a press then changes
 * nothing. The ready viewer's bar draws it, because that tab belongs to the
 * package's right panel. The full bar draws its label only where Agent's
 * label rule in `viewer-agent.css` holds it, and else its glyph alone, named
 * and titled by the label, so a drawing draws both forms. The compact bar
 * draws its glyph alone beside More, because the panel is a control of its
 * own, not a row of the menu.
 */
export function AgentTrigger({
  form = "label",
  pressed,
}: {
  form?: keyof typeof agentForms;
  /** Whether the Agent tab shows. */
  pressed: boolean;
}) {
  return (
    <Action
      instance={agentForms[form]}
      label="Agent"
      icon="agent"
      tone="quiet"
      size="sm"
      singleLine
      pressed={pressed}
      {...(form === "label" ? {} : { iconOnly: true })}
    />
  );
}

/** More, the compact bar's one menu: the quiet Button with its chevron. */
export function MoreTrigger({ to, disabled = false }: BarActionProps) {
  return (
    <Action
      instance="viewer-more"
      label="More"
      tone="quiet"
      size="sm"
      chevron
      singleLine
      to={to}
      disabled={disabled}
    />
  );
}
