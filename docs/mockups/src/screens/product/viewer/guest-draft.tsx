import { createContext, useContext } from "react";

import { Action } from "../page-parts";
import { Icon } from "../icons";

export type Guest = "a" | "b" | "c" | undefined;
export const GuestContext = createContext<Guest>(undefined);
export const useGuest = () => useContext(GuestContext);

export function GuestControl({ guest }: { guest: "a" | "b" | "c" }) {
  if (guest === "b")
    return (
      <span className="fo-canvas-account" title="Account">
        <Action instance="viewer-account" label="Account" tone="quiet" size="sm" block singleLine />
        <span
          className="fo-canvas-avatar"
          aria-hidden="true"
          style={{
            background: "var(--mk-color-surface-muted)",
            color: "var(--mk-color-text-secondary)",
            boxShadow: "inset 0 0 0 1px var(--mk-color-border)",
          }}
        >
          <Icon name="account" size={15} />
        </span>
      </span>
    );
  return (
    <span style={{ display: "flex", gap: 6 }}>
      <Action instance="viewer-sign-in" label="Sign in" tone={guest === "a" ? "secondary" : "quiet"} size="sm" singleLine />
      {guest === "c" && (
        <Action instance="viewer-sign-up" label="Sign up" tone="secondary" size="sm" singleLine />
      )}
    </span>
  );
}
