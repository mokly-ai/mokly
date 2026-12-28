import { wrapperBrand } from "../authoring/runtime.js";

/** A call site as the JSX runtimes receive it. */
export interface JsxSource {
  fileName: string;
  lineNumber: number;
  columnNumber: number;
  /** The id of the module, when Mokly gave it to the call. */
  moklyModule?: string;
}

const isWrapper = (type: unknown): boolean =>
  typeof type === "function" && wrapperBrand in type;

/**
 * Gives a wrapper its key and its call site in an element that a compiler sends
 * to `createElement`. Every other element keeps its props.
 */
export class WrapperKeys {
  private last: unknown;

  /** The props to spread in front of a `key` attribute, which then takes its value from `key`. */
  props(type: unknown, key: unknown, source: JsxSource): object | undefined {
    this.last = key;
    return isWrapper(type)
      ? { __moklyKey: key, __moklySource: source }
      : undefined;
  }

  key(): unknown {
    const key = this.last;
    this.last = undefined;
    return key;
  }

  /** Props that follow a `key` attribute, whose own `key` replaces it. */
  spread(type: unknown, props: unknown): unknown {
    if (!isWrapper(type)) return props;
    const copy: Record<string, unknown> = { ...(props as object) };
    return "key" in copy ? { ...copy, __moklyKey: copy.key } : copy;
  }
}
