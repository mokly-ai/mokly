import {
  fieldChromeTokens,
  Input,
  inputIconSize,
  inputSizeTokens,
} from "@firna/ui/input";
import { Spinner } from "@firna/ui/spinner";
import { useSharedUiTheme } from "@firna/ui/theme";
import type { ReactNode } from "react";

import { useCompact } from "../layout/viewport";

import { TextBar } from "./placeholders";

/**
 * A label whose words hold a name the answer supplies, such as "Type Mokly
 * Cloud to confirm": the known words before and after the name, and the width
 * of the bar that waits in its place.
 */
type WaitingLabel = { before: string; bar: string; after: string };

/** What a field holds: the reader's value, or its waiting form. */
type FieldContent =
  | {
      label: string;
      value: string;
      onChange: (next: string) => void;
      waiting?: false;
      hold?: never;
    }
  | {
      /**
       * The field's waiting form while a read runs: its label and its own
       * frame, read only and out of the tab order, holding a bar where its
       * value would be, or `hold`, the wait's name, where this field is the
       * place that names it. A label whose words the answer completes waits
       * with them.
       */
      label: string | WaitingLabel;
      waiting: true;
      hold?: ReactNode;
      value?: never;
      onChange?: never;
    };

type FieldProps = FieldContent & {
  name: string;
  /**
   * What the field holds: an address, a slug or another identifier, prose,
   * the password of an account that exists, which the field masks, or a
   * secret pasted from somewhere else, such as an API key, which the field
   * masks and no password manager fills.
   */
  type?: "email" | "identifier" | "text" | "password" | "secret";
  onFocus?: (value: string) => void;
  onBlur?: () => void;
  helper?: string;
  error?: string;
  disabled?: boolean;
  /**
   * A value the reader reads and copies rather than writes — a prepared link,
   * say. It stays focusable and selectable, because a control they cannot
   * reach is not one they can copy from.
   */
  readOnly?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  /**
   * The name of a read whose answer may change the value, while it runs. The
   * field stays editable and draws the package spinner at its end; the name,
   * unseen, describes the field.
   */
  reading?: string;
};

/**
 * What a waiting field holds where its value would be, in the frame's own
 * leading slot, so the frame sizes and places it. The slot is hidden from
 * assistive technology, so a name there describes the field instead.
 */
function waitingHold(
  id: string,
  hold: ReactNode,
  size: "md" | "lg",
): () => ReactNode {
  const sizing = inputSizeTokens(size);
  const held = (
    <span
      className="fo-wait-hold"
      id={hold === undefined ? undefined : id}
      style={{
        fontSize: sizing.inputFontSize,
        maxWidth: "calc(100cqw - " + (2 * sizing.paddingHorizontal + 2) + "px)",
      }}
    >
      {hold ?? <TextBar width="40cqw" />}
    </span>
  );
  return () => held;
}

/**
 * What a field draws at its end while a read runs: the package spinner, at
 * the frame's icon size. The slot is hidden from assistive technology, so the
 * read's name sits beside it, unseen, for the field to point at by `id`.
 */
function readingSpinner(
  id: string,
  name: string,
  size: "md" | "lg",
): () => ReactNode {
  const held = (
    <>
      <Spinner size={inputIconSize(size)} accessibilityLabel={name} />
      <span className="fo-sr-only" id={id}>
        {name}
      </span>
    </>
  );
  return () => held;
}

/**
 * A field whose label waits for a name the answer supplies: the label row and
 * the frame that the package draws, from its own tokens and at its own gap,
 * with a bar between the label's known words. The label names the field,
 * which points at it by `id`.
 */
function WaitingLabelled({
  id,
  words,
  children,
}: {
  id: string;
  words: WaitingLabel;
  children: ReactNode;
}) {
  const { field, fieldLabel } = fieldChromeTokens(useSharedUiTheme());
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: field.gap }}>
      <span
        id={id}
        style={{
          color: fieldLabel.color,
          fontFamily: fieldLabel.fontFamily,
          fontSize: fieldLabel.fontSize,
          fontWeight: fieldLabel.fontWeight,
          lineHeight: fieldLabel.lineHeight + "px",
        }}
      >
        {words.before} <TextBar width={words.bar} /> {words.after}
      </span>
      {children}
    </div>
  );
}

/** A labelled field: the package Input, sized and configured by intent. */
export function Field(props: FieldProps) {
  const {
    label,
    name,
    type = "text",
    onFocus,
    onBlur,
    helper,
    error,
    disabled,
    readOnly,
    autoFocus,
    placeholder,
    reading,
  } = props;
  const compact = useCompact();
  const size = compact ? "lg" : "md";
  const identifier = type === "identifier";
  // A password is the reader's own, so it is masked and a password manager
  // fills it. A secret is pasted from somewhere else, such as an API key, so
  // it is masked and asks for no saved password. Like an identifier, neither
  // is ever rewritten by the keyboard.
  const password = type === "password";
  const masked = password || type === "secret";
  const waits = props.waiting === true;
  const value = props.waiting ? "" : props.value;
  const describedBy = name + "-waiting";
  const labelWaits = typeof label === "string" ? undefined : label;
  const labelId = name + "-label";
  const readingId = name + "-reading";
  const reads = !waits && reading !== undefined;
  const field = (
    <Input
      nativeID={name}
      label={typeof label === "string" ? label : undefined}
      size={size}
      value={value}
      onChangeText={props.waiting ? undefined : props.onChange}
      onFocus={(event) => {
        const native = event.nativeEvent as typeof event.nativeEvent & {
          text?: string;
        };
        onFocus?.(native.text ?? value);
      }}
      onBlur={onBlur}
      keyboardType={type === "email" ? "email-address" : "default"}
      autoComplete={
        type === "email" ? "email" : password ? "current-password" : "off"
      }
      {...(masked ? { secureTextEntry: true } : {})}
      {...(identifier || masked
        ? {
            autoCapitalize: "none" as const,
            autoCorrect: false,
            spellCheck: false,
          }
        : {})}
      autoFocus={autoFocus}
      placeholder={waits ? undefined : placeholder}
      editable={!disabled && !readOnly && !waits}
      aria-disabled={Boolean(disabled)}
      aria-readonly={readOnly ? true : undefined}
      tabIndex={disabled || waits ? -1 : 0}
      {...(props.waiting
        ? { prefixIcon: waitingHold(describedBy, props.hold, size) }
        : {})}
      {...(props.waiting && props.hold !== undefined
        ? { "aria-describedby": describedBy }
        : {})}
      {...(reads
        ? {
            suffixIcon: readingSpinner(readingId, reading, size),
            "aria-describedby": readingId,
          }
        : {})}
      {...(labelWaits ? { "aria-labelledby": labelId } : {})}
      error={waits ? undefined : error}
      hint={error && !waits ? undefined : helper}
      testID={"field-" + name}
    />
  );
  return (
    <div className={waits ? "field-layout fo-wait-input" : "field-layout"}>
      {labelWaits ? (
        <WaitingLabelled id={labelId} words={labelWaits}>
          {field}
        </WaitingLabelled>
      ) : (
        field
      )}
    </div>
  );
}
