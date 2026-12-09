import { useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import type { ReactNode } from "react";
import { View } from "react-native";

/**
 * The package's popover surface around a short note, such as the attach
 * clip's "Coming soon", in the chrome of an open menu: its fill, hairline,
 * radius and shadow. The frame that holds it places it, so the surface keeps
 * its place in that frame's flow, with 4px above and below its one line.
 */
export function PopoverSurface({ children }: { children: ReactNode }) {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View
      style={[chrome.surface, { position: "relative", paddingVertical: 4 }]}
    >
      {children}
    </View>
  );
}
