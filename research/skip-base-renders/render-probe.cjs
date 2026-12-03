"use strict";
// Research probe: count reads of the clock, random values, the environment,
// locale and time zone, and files, by caller class, in every Node process that
// loads it through NODE_OPTIONS="--require <this file>". Writes one JSON file per
// process into RESEARCH_PROBE_DIR every 5 seconds and at exit.

const fs = require("node:fs");
const path = require("node:path");

const directory = process.env.RESEARCH_PROBE_DIR;
if (directory) {
  const self = __filename;
  const counts = new Map();
  let active = false;
  const readFileSync = fs.readFileSync;
  const writeFileSync = fs.writeFileSync;

  const classify = () => {
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 14;
    const stack = new Error().stack || "";
    Error.stackTraceLimit = limit;
    const frames = stack.split("\n").slice(1).map((line) => line.trim());
    for (const frame of frames) {
      if (frame.includes(self) || frame.includes("node:internal")) continue;
      if (frame.includes("eval at") || /<anonymous>:\d+:\d+\)?$/.test(frame)) {
        const name = frame.replace(/^at /, "").replace(/ \(.*$/, "");
        return ["bundle", name];
      }
      if (frame.includes("/@mokly/mokly/dist/") || frame.includes("/packages/mokly/dist/"))
        return ["mokly", frame.replace(/.*\/dist\//, "").replace(/[:)].*$/, "")];
      const match = frame.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
      if (match) return ["package", match[1]];
      return ["other", frame.slice(0, 120)];
    }
    return ["unknown", ""];
  };

  const count = (api) => {
    if (active) return;
    active = true;
    try {
      const [kind, site] = classify();
      const key = `${api}\t${kind}\t${site}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    } finally {
      active = false;
    }
  };

  const wrap = (owner, name, api) => {
    let original;
    try {
      original = owner[name];
    } catch {
      return;
    }
    if (typeof original !== "function") return;
    const probed = function probed(...args) {
      count(api);
      return original.apply(this, args);
    };
    for (const member of Object.getOwnPropertyNames(original)) {
      if (["length", "name", "prototype", "caller", "arguments"].includes(member)) continue;
      try {
        Object.defineProperty(probed, member, Object.getOwnPropertyDescriptor(original, member));
      } catch {
        /* Keep the members that can be copied. */
      }
    }
    try {
      Object.defineProperty(owner, name, {
        configurable: true,
        writable: true,
        value: probed,
      });
    } catch {
      /* A frozen or accessor-only member stays unprobed. */
    }
  };

  const OriginalDate = Date;
  const ProbedDate = new Proxy(OriginalDate, {
    construct(target, args, newTarget) {
      if (args.length === 0) count("new Date()");
      return Reflect.construct(target, args, newTarget === ProbedDate ? target : newTarget);
    },
    apply(target, thisArg, args) {
      count("Date()");
      return Reflect.apply(target, thisArg, args);
    },
  });
  globalThis.Date = ProbedDate;
  wrap(OriginalDate, "now", "Date.now");
  for (const name of [
    "getHours", "getDate", "getDay", "getMonth", "getFullYear", "getMinutes",
    "getTimezoneOffset", "toString", "toDateString", "toTimeString",
    "toLocaleString", "toLocaleDateString", "toLocaleTimeString",
  ])
    wrap(OriginalDate.prototype, name, `Date#${name}`);
  wrap(Number.prototype, "toLocaleString", "Number#toLocaleString");
  wrap(String.prototype, "localeCompare", "String#localeCompare");
  for (const name of ["DateTimeFormat", "NumberFormat", "RelativeTimeFormat", "Collator", "PluralRules"]) {
    const original = Intl[name];
    if (typeof original !== "function") continue;
    Intl[name] = new Proxy(original, {
      construct(target, args, newTarget) {
        count(`new Intl.${name}`);
        return Reflect.construct(target, args, newTarget === Intl[name] ? target : newTarget);
      },
      apply(target, thisArg, args) {
        count(`Intl.${name}()`);
        return Reflect.apply(target, thisArg, args);
      },
    });
  }
  wrap(Math, "random", "Math.random");
  if (globalThis.performance) wrap(globalThis.performance, "now", "performance.now");
  wrap(process, "hrtime", "process.hrtime");
  if (process.hrtime && process.hrtime.bigint) {
    const bigint = process.hrtime.bigint;
    process.hrtime.bigint = function probed() {
      count("process.hrtime.bigint");
      return bigint.call(this);
    };
  }
  wrap(process, "cwd", "process.cwd");
  const crypto = require("node:crypto");
  wrap(crypto, "randomUUID", "crypto.randomUUID");
  wrap(crypto, "randomBytes", "crypto.randomBytes");
  wrap(crypto, "getRandomValues", "crypto.getRandomValues");
  if (globalThis.crypto) {
    wrap(globalThis.crypto, "randomUUID", "webcrypto.randomUUID");
    wrap(globalThis.crypto, "getRandomValues", "webcrypto.getRandomValues");
  }
  const os = require("node:os");
  for (const name of ["hostname", "userInfo", "homedir", "tmpdir", "platform", "cpus"])
    wrap(os, name, `os.${name}`);
  for (const name of ["readFileSync", "existsSync", "statSync", "readdirSync", "lstatSync", "realpathSync"])
    wrap(fs, name, `fs.${name}`);
  const environment = process.env;
  Object.defineProperty(process, "env", {
    configurable: true,
    enumerable: true,
    writable: true,
    value: new Proxy(environment, {
      get(target, property, receiver) {
        if (typeof property === "string") count(`env.${property}`);
        return Reflect.get(target, property, receiver);
      },
    }),
  });

  const flush = () => {
    const rows = [...counts.entries()].map(([key, value]) => {
      const [api, kind, site] = key.split("\t");
      return { api, kind, site, count: value };
    });
    try {
      writeFileSync(
        path.join(directory, `probe-${process.pid}.json`),
        JSON.stringify({ pid: process.pid, argv: process.argv.slice(1, 3), rows }),
      );
    } catch {
      /* Probe output is best effort. */
    }
  };
  setInterval(flush, 5000).unref();
  process.on("exit", flush);
  void readFileSync;
}
