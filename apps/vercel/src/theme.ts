import { defaultTheme, type Theme } from "tui"

const PAGE = "#000000"
const SURFACE = "#0a0a0a"
const TEXT = "#ededed"
const MUTED = "#a1a1a1"
const ACCENT = "#52a8ff"
const GREEN = "#62c073"
const AMBER = "#ffb224"
const RED = "#ff6166"

/** @experimental */
const vercelTheme: Theme = {
  ...defaultTheme,
  primary: { fg: TEXT, bold: true },
  success: { fg: GREEN, bold: true },
  destructive: { fg: RED, bold: true },
  muted: { fg: MUTED },
  highlight: { fg: TEXT, bg: "#171717", bold: true },
  selected: { fg: TEXT, bold: true },
  link: { fg: ACCENT, underline: true },
  heading: { fg: TEXT, bold: true },
  border: { fg: "#333333" },
  warning: { fg: AMBER, bold: true },
  info: { fg: ACCENT },
  selection: { bg: "#171717" },
  focusBorder: { fg: ACCENT, bold: true },
  surface: { bg: SURFACE },
}

export { AMBER, GREEN, MUTED, PAGE, RED, SURFACE, TEXT, ACCENT as BLUE, vercelTheme }
