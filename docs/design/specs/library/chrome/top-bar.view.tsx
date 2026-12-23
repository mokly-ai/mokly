import { mockLink, type Viewport } from "@mokly/mokly";

import { HostSlot } from "../../../../../packages/ui/src/embedded-layout/host-slot.js";
import { TopBar } from "../../../../../packages/ui/src/top-bar/top-bar.js";
import { CloudBarScope, cloudBarSlots } from "../../parts/cloud_bar.js";
import type { DesignDestination } from "../../parts/destinations.js";

import { appearanceSelector } from "./appearance-selector.js";
import type { TopBarProps } from "./top-bar.js";

/** A static artboard's address for a design destination, or none. */
function address(to: DesignDestination | undefined): string | undefined {
  return to === undefined ? undefined : mockLink(to);
}

/**
 * The shipped top bar, which draws no menu, as the shell's bar does. A
 * static artboard runs no script, so its brand links to its artboard, or is a
 * picture without one.
 * The bar's frame carries the flag that this component's stylesheet draws:
 * the compact bar of a mobile render at every width.
 *
 * The cloud's bar is the embedded bar: the cloud's controls fill its host
 * slots and it has no appearance selector. It stands in the embedded
 * layout's viewer root and top host, whose width switches it to the compact
 * bar, and its slots are the layout's slot
 * containers. Its frame
 * is also the cloud's viewer root, the container whose width chooses the
 * cloud's full bar or its compact bar with More, as the cloud's drawings
 * choose.
 */
export function TopBarView(props: TopBarViewProps) {
  if (props.host !== "cloud") return <BarFrame {...props} />;
  return (
    <CloudBarScope viewport={props.viewport}>
      <BarFrame {...props} />
    </CloudBarScope>
  );
}

type TopBarViewProps = TopBarProps & {
  appearance: NonNullable<TopBarProps["appearance"]>;
  viewport: Viewport;
};

function BarFrame({
  appearance,
  appearanceChanged,
  brandDestination,
  host,
  people,
  viewport,
}: TopBarViewProps) {
  const compact = viewport === "mobile";
  const cloud = host === "cloud";
  const bar = (
    <TopBar
      brandHref={address(brandDestination)}
      end={
        cloud ? undefined : (
          <appearanceSelector.Component
            value={appearance}
            {...(appearanceChanged === undefined
              ? {}
              : { otherSchemeChanged: appearanceChanged })}
            compact={compact}
          />
        )
      }
      {...(cloud ? { host: cloudHost(people, viewport) } : {})}
      interactive={false}
    />
  );
  return cloud ? (
    <div
      className="mbk-topbar-frame mokly-viewer fo-viewer-screen cv-cloud-bar"
      data-compact={compact ? "" : undefined}
    >
      <div className="mokly-top-host mbk-reset">{bar}</div>
    </div>
  ) : (
    <div className="mbk-topbar-frame" data-compact={compact ? "" : undefined}>
      {bar}
    </div>
  );
}

/** The cloud's controls in the embedded layout's three top-bar slots. */
function cloudHost(people: TopBarProps["people"], viewport: Viewport) {
  const slots = cloudBarSlots({ people, viewport });
  return {
    start: <HostSlot name="topBarStart">{slots.start}</HostSlot>,
    center: <HostSlot name="topBarCenter">{slots.center}</HostSlot>,
    end: <HostSlot name="topBarEnd">{slots.end}</HostSlot>,
  };
}
