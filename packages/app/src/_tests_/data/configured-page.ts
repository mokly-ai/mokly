import { createElement } from "react";
import type { ReactNode } from "react";

import { ConfigurationProvider } from "../../data/configuration-provider";

import { configuration } from "./agent-fixtures";

const readAnswer = async () => configuration({ billing: true });

/**
 * The page's configuration around a surface whose test is not about it: every
 * switch is on, and its read reaches neither the API nor a mock of it.
 */
export function ConfiguredPage({ children }: { children?: ReactNode }) {
  return createElement(ConfigurationProvider, { readAnswer, children });
}
