import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { TestContext } from "node:test";

import { findHostCli } from "../host-cli.js";
import type { HostSignal } from "../host-stop.js";
import {
  createHostSupervisor,
  type SupervisorDependencies,
} from "../host-supervisor.js";

export const firstId = "1234567890abcdef";
export const secondId = "fedcba0987654321";

export class HostDouble extends EventEmitter {
  readonly stdin = new PassThrough();
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  requests = "";

  constructor(readonly pid: number | undefined = undefined) {
    super();
    this.stdin.setEncoding("utf8").on("data", (line: string) => {
      this.requests += line;
    });
  }

  line(value: unknown) {
    this.stdout.write(JSON.stringify(value) + "\n");
  }

  hello() {
    this.line({ type: "hello", hostVersion: 1, version: "0.31.2" });
  }

  close() {
    this.stdout.end();
    this.stderr.end();
    this.emit("close");
  }
}

export function hostFixture(
  context: TestContext,
  overrides: Partial<SupervisorDependencies> = {},
) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const children: HostDouble[] = [];
  const warnings: unknown[] = [];
  const spawns: Parameters<SupervisorDependencies["spawn"]>[] = [];
  const signals: [pid: number, signal: HostSignal][] = [];
  const lookedUp: string[] = [];
  const install = { executable: true, version: "0.31.2" };
  const hosts = createHostSupervisor({
    userData: "/data",
    checkout: async (id) => {
      if (id !== firstId && id !== secondId) return null;
      return {
        id,
        folder: id === firstId ? "/checkout" : "/other",
        configPath: "ui/mokly.config.json",
        branch: "main",
      };
    },
    findCli: (checkout) => {
      lookedUp.push(checkout.id);
      return findHostCli(checkout, {
        executable: async (path) =>
          install.executable &&
          path === checkout.folder + "/node_modules/.bin/mokly",
        read: async () => JSON.stringify({ version: install.version }),
      });
    },
    environment: async () => ({
      PATH: "/login/bin",
      HOME: "/reader",
      MOKLY_LIFELINE: "inherited",
    }),
    spawn: (...args) => {
      spawns.push(args);
      const child = new HostDouble(1000 + children.length);
      children.push(child);
      return child;
    },
    signalGroup: (pid, signal) => signals.push([pid, signal]),
    warn: (error) => warnings.push(error),
    schedule: (callback, delay) => {
      const timer = setTimeout(callback, delay);
      return () => clearTimeout(timer);
    },
    ...overrides,
  });
  return {
    children,
    warnings,
    spawns,
    signals,
    lookedUp,
    hosts,
    install,
    clock: context.mock.timers,
  };
}
