import { defaultTheme, type Theme } from "tui"

const PAGE = "#000000"
const SIDEBAR = "#000000"
const SURFACE = "#0a0a0a"
const RAISED = "#171717"
const TEXT = "#ededed"
const MUTED = "#a1a1a1"
const HAIRLINE = "#262626"
const BORDER = "#333333"
const ACCENT = "#52a8ff"
const MARK = "#00d26a"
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
  highlight: { fg: TEXT, bg: RAISED, bold: true },
  selected: { fg: TEXT, bold: true },
  link: { fg: ACCENT, underline: true },
  heading: { fg: TEXT, bold: true },
  border: { fg: BORDER },
  warning: { fg: AMBER, bold: true },
  info: { fg: ACCENT },
  selection: { bg: RAISED },
  focusBorder: { fg: TEXT, bold: true },
  surface: { bg: SURFACE },
}

export {
  AMBER,
  BORDER,
  GREEN,
  HAIRLINE,
  MARK,
  MUTED,
  PAGE,
  RAISED,
  RED,
  SIDEBAR,
  SURFACE,
  TEXT,
  ACCENT as BLUE,
  vercelTheme,
}
