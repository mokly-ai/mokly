import { existsSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { URL } from "node:url";

const webRuntime = createRequire(import.meta.url).resolve("react-native-web");

/**
 * The one locale of every test: each `Intl` constructor and `toLocale*String`
 * call that names no locale gets it, so that formatted dates, times and
 * numbers read the same under any `LANG` or `LC_ALL` of the machine.
 */
const testLocale = "en-US";
const localeOf = (locales) =>
  locales === undefined || (Array.isArray(locales) && locales.length === 0)
    ? testLocale
    : locales;

for (const name of [
  "Collator",
  "DateTimeFormat",
  "DisplayNames",
  "DurationFormat",
  "ListFormat",
  "NumberFormat",
  "PluralRules",
  "RelativeTimeFormat",
  "Segmenter",
]) {
  const Native = Intl[name];
  if (!Native) continue;
  function Fixed(locales, options) {
    return new Native(localeOf(locales), options);
  }
  Object.setPrototypeOf(Fixed, Native);
  Fixed.prototype = Native.prototype;
  Object.defineProperty(Fixed, "name", { value: name });
  Intl[name] = Fixed;
}

for (const [prototype, names] of [
  [
    Date.prototype,
    ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"],
  ],
  [Number.prototype, ["toLocaleString"]],
  [BigInt.prototype, ["toLocaleString"]],
]) {
  for (const name of names) {
    const native = prototype[name];
    Object.defineProperty(prototype, name, {
      value: function (locales, options) {
        return native.call(this, localeOf(locales), options);
      },
      writable: true,
      configurable: true,
    });
  }
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
      const stem = specifier.replace(/\.(?:jsx?|tsx?)$/, "");
      for (const extension of [".web.tsx", ".web.ts", ".web.js"]) {
        const candidate = new URL(stem + extension, context.parentURL);
        if (existsSync(candidate)) return nextResolve(candidate.href, context);
      }
    }
    // The workspace's Mokly packages export ES modules alone, which a
    // CommonJS test module requires through their `import` condition.
    if (
      specifier.startsWith("@mokly/") &&
      !context.conditions.includes("import")
    )
      return nextResolve(specifier, {
        ...context,
        conditions: [...context.conditions, "import"],
      });
    return nextResolve(
      specifier === "react-native" || specifier === "react-native-web"
        ? webRuntime
        : specifier,
      context,
    );
  },
});
