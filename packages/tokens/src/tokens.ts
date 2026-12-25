import { palettes } from "@mokly/ui/palette";

/** The two color schemes every token table and generated document defines. */
export type TokenColorScheme = "light" | "dark";

/** The two viewports the type ramp and generated documents are sized for. */
export type TokenViewport = "mobile" | "desktop";

/**
 * Canvas roles and their cloud semantic names share one palette source. The
 * focus indicator is the accent ink, as the Browse shell's focus ring is.
 */
function canvasTokens(scheme: TokenColorScheme) {
  const color = palettes.canvas[scheme];
  return {
    ...color,
    accent: color.signalDeep,
    accentHover: color.signalDeep,
    accentActive: color.signalDeep,
    accentSolid: color.signalFill,
    onAccent: color.onSignalFill,
    accentSoft: color.signalSoft,
    focus: color.signalDeep,
  };
}

/**
 * The solid fills of the operator's notice bar and the ink on each. They are
 * the same in both schemes, so every reader sees the color that the operator
 * chose.
 */
const notice = {
  blue: { fill: "#175cd3", ink: "#ffffff" },
  green: { fill: "#067a45", ink: "#ffffff" },
  amber: { fill: "#f2c14e", ink: "#121214" },
  red: { fill: "#b42332", ink: "#ffffff" },
} as const;

/** A notice color with a fill of its own. The neutral bar has none. */
export type NoticeFill = keyof typeof notice;

/** Canonical visual values shared by the catalogue, application and site. */
export const tokens = {
  color: {
    light: {
      ...canvasTokens("light"),
      success: "#2f5945",
      successSoft: "#e3eee6",
      warning: "#80570c",
      warningSoft: "#fff2ce",
      warningInverse: "#f2c14e",
      danger: "#b42332",
      dangerSoft: "#ffe9ea",
      info: "#175cd3",
      infoSoft: "#e8f0ff",
      paper: "#f8f6ef",
      paperMuted: "#eceee3",
      paperSurface: "#fffdf7",
      paperInk: "#302f28",
      paperInkMuted: "#64685b",
      paperLine: "#dcded2",
      paperLineStrong: "#808774",
      artSage: "#e8eddf",
      artMint: "#e4eee7",
      artOlive: "#ebecdf",
      windowClose: "#ff5f57",
      windowMinimize: "#febc2e",
      windowZoom: "#28c840",
      notice,
    },
    dark: {
      ...canvasTokens("dark"),
      success: "#a3cdb4",
      successSoft: "#223029",
      warning: "#f4cd75",
      warningSoft: "#3b3015",
      warningInverse: "#a16207",
      danger: "#ffafb7",
      dangerSoft: "#441e28",
      info: "#9fc3ff",
      infoSoft: "#182f4f",
      paper: "#191b16",
      paperMuted: "#262b22",
      paperSurface: "#22251e",
      paperInk: "#f4f2e9",
      paperInkMuted: "#b8c0ab",
      paperLine: "#404638",
      paperLineStrong: "#879477",
      artSage: "#303b29",
      artMint: "#233b2d",
      artOlive: "#353925",
      windowClose: "#ff5f57",
      windowMinimize: "#febc2e",
      windowZoom: "#28c840",
      notice,
    },
  },
  font: {
    sans: palettes.canvas.fonts.sans,
    mono: palettes.canvas.fonts.mono,
    display: 'Georgia, "Times New Roman", serif',
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  type: {
    nano: {
      mobile: ["0.625rem", "0.875rem"],
      desktop: ["0.625rem", "0.875rem"],
      weight: 500,
    },
    editorial: {
      mobile: ["3.25rem", "3.375rem"],
      desktop: ["5.125rem", "5.25rem"],
      weight: 400,
    },
    uiLabel: {
      mobile: ["0.6875rem", "1rem"],
      desktop: ["0.6875rem", "1rem"],
      weight: 600,
    },
    uiSmall: {
      mobile: ["0.75rem", "1.125rem"],
      desktop: ["0.75rem", "1.125rem"],
      weight: 400,
    },
    ui: {
      mobile: ["0.8125rem", "1.25rem"],
      desktop: ["0.8125rem", "1.25rem"],
      weight: 400,
    },
    uiTitle: {
      mobile: ["0.9375rem", "1.375rem"],
      desktop: ["0.9375rem", "1.375rem"],
      weight: 600,
    },
    paneTitle: {
      mobile: ["1.125rem", "1.5rem"],
      desktop: ["1.25rem", "1.75rem"],
      weight: 600,
    },
    pageTitle: {
      mobile: ["1.25rem", "1.75rem"],
      desktop: ["1.5rem", "2rem"],
      weight: 600,
    },
    caption: {
      mobile: ["0.75rem", "1.125rem"],
      desktop: ["0.75rem", "1.125rem"],
      weight: 500,
    },
    small: {
      mobile: ["0.875rem", "1.25rem"],
      desktop: ["0.875rem", "1.25rem"],
      weight: 400,
    },
    body: {
      mobile: ["1rem", "1.5rem"],
      desktop: ["1rem", "1.5rem"],
      weight: 400,
    },
    lead: {
      mobile: ["1.25rem", "1.875rem"],
      desktop: ["1.25rem", "1.875rem"],
      weight: 400,
    },
    heading3: {
      mobile: ["1.5rem", "2rem"],
      desktop: ["1.5rem", "2rem"],
      weight: 600,
    },
    heading2: {
      mobile: ["1.75rem", "2.25rem"],
      desktop: ["2rem", "2.5rem"],
      weight: 600,
    },
    heading1: {
      mobile: ["2.25rem", "2.75rem"],
      desktop: ["3rem", "3.5rem"],
      weight: 600,
    },
    display: {
      mobile: ["2.5rem", "2.875rem"],
      desktop: ["4rem", "4.5rem"],
      weight: 600,
    },
    hero: {
      mobile: ["2.75rem", "3rem"],
      desktop: ["4rem", "4.25rem"],
      weight: 600,
    },
  },
  space: {
    0: "0",
    1: "0.25rem",
    2: "0.5rem",
    3: "0.75rem",
    4: "1rem",
    5: "1.25rem",
    6: "1.5rem",
    8: "2rem",
    10: "2.5rem",
    12: "3rem",
    16: "4rem",
    20: "5rem",
    24: "6rem",
  },
  radius: {
    tight: "4px",
    small: "6px",
    chrome: "8px",
    medium: "10px",
    large: "16px",
    xlarge: "24px",
    pill: "999px",
  },
  shadow: {
    light: {
      none: "none",
      small: "0 1px 2px rgb(35 33 30 / 6%)",
      medium: "0 1px 2px rgb(35 33 30 / 5%), 0 8px 20px rgb(35 33 30 / 8%)",
      large: "0 1px 3px rgb(35 33 30 / 6%), 0 28px 72px rgb(35 33 30 / 18%)",
    },
    dark: {
      none: "none",
      small: "0 1px 2px rgb(0 0 0 / 40%)",
      medium: "0 1px 2px rgb(0 0 0 / 34%), 0 8px 20px rgb(0 0 0 / 46%)",
      large: "0 1px 3px rgb(0 0 0 / 40%), 0 28px 72px rgb(0 0 0 / 62%)",
    },
  },
  layout: {
    breakpoint: "768px",
    contentMax: "1120px",
    proseMax: "65ch",
    formMax: "440px",
    gutterMobile: "20px",
    gutterDesktop: "40px",
    controlMin: "44px",
    sectionMobile: "48px",
    sectionDesktop: "80px",
    topbar: "48px",
    rail: "212px",
    documentMax: "912px",
    siteWide: "1360px",
    siteDocument: "768px",
    sitePolicy: "840px",
    siteSidebar: "272px",
    siteOnPage: "240px",
    siteRailBreakpoint: "1100px",
    siteStageMobile: "520px",
    siteStageDesktop: "624px",
    dialogMax: "960px",
    entryMax: "440px",
    rowMin: "44px",
    screenMobileWidth: "390px",
    screenDesktopWidth: "1440px",
    screenMobileHeight: "844px",
    screenDesktopHeight: "900px",
  },
  motion: {
    fast: "120ms",
    standard: "180ms",
    easing: "cubic-bezier(0.2, 0, 0, 1)",
  },
} as const;
