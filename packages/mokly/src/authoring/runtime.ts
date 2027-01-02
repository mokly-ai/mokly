import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";

import type * as React from "react";

import type { InstanceDraft } from "../generated/sidecar/InstanceDraft.js";
import type { InstanceEdit } from "../generated/sidecar/InstanceEdit.js";
import type { RemovedField } from "../generated/sidecar/RemovedField.js";
import type { SlotDraft } from "../generated/sidecar/SlotDraft.js";

import {
  earlierCompileHint,
  failOnAuthoringErrors,
  runsInAnotherCompile,
  runningSession,
} from "./errors.js";
import { linkToken } from "./link-tokens.js";
import type { RenderContext } from "./types.js";
import type { SourcePaths } from "./usage.js";

export const brand = Symbol.for("mokly.definition");
export const wrapperBrand = Symbol.for("mokly.component");
/** Input fields that an entry can still declare, and whose values Mokly ignores. */
const removedFieldNames: Readonly<Record<RemovedField, true>> = {
  rationale: true,
  relatedDocs: true,
};

/** The removed fields that an input declares, without reading their values. */
export function declaredRemovedFields(input: object): RemovedField[] {
  return Object.keys(removedFieldNames).filter((field): field is RemovedField =>
    Object.hasOwn(input, field),
  );
}

/** Whether a key names a removed field. */
export function isRemovedField(key: PropertyKey): boolean {
  return Object.hasOwn(removedFieldNames, key);
}

export interface DefinitionData {
  kind: string;
  input: Record<string, unknown>;
  source?: string;
  definingModule?: string;
  runtime: AuthoringRuntime;
}
export const definitions = new WeakMap<object, DefinitionData>();
export interface Registration {
  handle: string;
  path?: string;
  title?: string;
}
export interface Owner {
  kind: "entry" | "instance";
  instanceKey?: string;
  slotKey?: string;
  /**
   * The supplied slot around the use. Slots inside one outer slot share its
   * `slotKey`. The sites of nested renders start with `nestedSite`.
   */
  site?: string;
  seen: Set<string>;
}
/** What two uses must share to be one instance. */
export interface UseInputs {
  record: string;
  /** The slot that each slot of the use forwards, by slot name. */
  sources: ReadonlyMap<string, string | undefined>;
}
/** The uses that share one id, with what they recorded. */
export interface HeldId {
  order: number;
  /** The slots that hold a use with the id. */
  sites: Set<string | undefined>;
  record?: string;
  sources: Map<string, string | undefined>;
  /** The uses that have the id also without the other uses of the view. */
  drafts: InstanceDraft[];
}
/** The ids of one input scope, or of one kind of use in it. */
export interface IdTable {
  held: Map<string, HeldId>;
  /** The ids that each use of a slot got, by the id that the slot alone gives it. */
  sites: Map<string | undefined, Map<string, string[]>>;
}
/** The ids of an input scope, and those that each kind of use has alone. */
export interface InputIds {
  all: IdTable;
  direct: IdTable;
  nested: IdTable;
}
export interface MarkerToken {
  comment: string;
  pairedToken: string;
}

export interface RenderSession {
  storyComponentHandle?: string;
  context: RenderContext;
  sourceRoot: string;
  dependencyRoots: readonly string[];
  /** The invocation source path of each file name of this render. */
  sourcePaths: SourcePaths;
  location: string;
  /** Temporary prop edits by instance key, absent for a saved view. */
  instanceEdits?: Readonly<Record<string, InstanceEdit>> | undefined;
  inputIds: Map<string, InputIds>;
  /** The owner of the uses in nested React renders, which get no context of this one. */
  nestedOwner: Owner;
  /**
   * Each use that a nested render moved to another id, with what holds the id
   * that the use has without the others.
   */
  displaced: Map<InstanceDraft, HeldId>;
  instances: InstanceDraft[];
  slots: SlotDraft[];
  registrations: {
    get(value: object): Registration | undefined;
    split(value: object, source?: string): string;
  };
  markers: Map<string, MarkerToken>;
  placeholders: Set<string>;
  boundaries: (
    start: string,
    end: string,
  ) => [React.ReactNode, React.ReactNode];
  /** The number of the last region id. */
  regions: number;
  nextRegion: () => string;
  link: (target: unknown, fragment?: string, source?: string) => string;
  logicalLink: (value: string) => string;
}

/** Per-render adapter views preserve supplier ownership without changing delivery. */
export interface StyleCapture {
  entryOwner: string | undefined;
  run<T>(owner: string | undefined, body: () => T): T;
  wrap(owner: string | undefined, node: React.ReactNode): React.ReactNode;
}

/** A generation owns its React instance and contexts. No attribution is global. */
export class AuthoringRuntime {
  readonly links = new Map<
    string,
    { target: unknown; fragment?: string; source?: string }
  >();
  private active = new AsyncLocalStorage<RenderSession>();
  private reactValue?: typeof React;
  private contextsValue?: {
    session: React.Context<RenderSession | null>;
    owner: React.Context<Owner | null>;
    ignore: React.Context<boolean>;
    styles: React.Context<StyleCapture | null>;
  };

  /**
   * `compile` is one object for all runtimes of one evaluated compile. The
   * default runtime, which code outside each compile uses, has none.
   */
  constructor(
    react?: typeof React,
    readonly compile?: object,
  ) {
    if (react) this.reactValue = react;
  }

  get react(): typeof React {
    return (this.reactValue ??= createRequire(import.meta.url)("react"));
  }

  get contexts() {
    return (this.contextsValue ??= {
      session: this.react.createContext<RenderSession | null>(null),
      owner: this.react.createContext<Owner | null>(null),
      ignore: this.react.createContext(true),
      styles: this.react.createContext<StyleCapture | null>(null),
    });
  }

  /**
   * The session of the running render. The async storage serves the
   * asynchronous work around a render, such as the loaders of a story. In a
   * listener, it is that of the emitter, so it can be empty or out of date.
   */
  currentSession(): RenderSession | undefined {
    return runningSession(this) ?? this.active.getStore();
  }

  session(): RenderSession {
    const session = this.currentSession();
    if (!session)
      throw new Error(
        `Mokly markers require a sidecar render context${runsInAnotherCompile(this) ? earlierCompileHint : ""}`,
      );
    return session;
  }

  /** Run asynchronous work of a session. */
  withSession<T>(session: RenderSession, callback: () => T): T {
    return this.active.run(session, callback);
  }

  /**
   * Run one synchronous render of a session, which fails with the first error
   * of Mokly's own code in it.
   */
  render<T>(session: RenderSession, render: () => T): T {
    return failOnAuthoringErrors(render, { runtime: this, session });
  }

  definitionLink(target: unknown, fragment?: string, source?: string): string {
    const active = this.currentSession();
    if (active) return active.link(target, fragment, source);
    const token = linkToken(this.compile !== undefined);
    this.links.set(token, {
      target,
      ...(fragment !== undefined ? { fragment } : {}),
      ...(source !== undefined ? { source } : {}),
    });
    return token;
  }
}

export const defaultRuntime = new AuthoringRuntime();

export function definitionData(value: unknown): DefinitionData | undefined {
  return typeof value === "object" && value !== null
    ? definitions.get(value)
    : undefined;
}
