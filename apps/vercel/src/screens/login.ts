import { center, type Frame, Input, drawBox, paint, split, text, truncate } from "tui"
import { drawTriangle } from "../triangle.ts"
import { MUTED, PAGE, SURFACE, TEXT } from "../theme.ts"
import type { Session } from "../session.ts"

/**
 * Login, only when no token is on the machine.
 * @experimental
 */
function drawLogin(frame: Frame, session: Session) {
  paint(frame, frame.rect, { bg: PAGE })
  const stack = center(frame.rect, Math.min(64, Math.max(24, frame.rect.columns - 4)), 20)
  const [mark, form] = split(stack, "rows", [8, -1], 1)
  drawTriangle(frame, mark)
  paint(frame, form, { bg: SURFACE })
  const inner = drawBox(frame.cells, form, {
    style: frame.styles.style({ fg: TEXT, bg: SURFACE }),
  })
  const x = inner.x + 2
  const width = Math.max(0, inner.columns - 4)
  text(frame, x, inner.y, truncate("Log in to Vercel", width), {
    fg: TEXT,
    bg: SURFACE,
    bold: true,
  })
  text(
    frame,
    x,
    inner.y + 1,
    truncate("Paste an access token from vercel.com/account/tokens.", width),
    {
      fg: MUTED,
      bg: SURFACE,
    },
  )
  Input.Root(
    frame,
    {
      id: "token",
      label: "Access token",
      agent: "secret",
      value: session.state.tokenInput,
      placeholder: "vercel_...",
      onValueChange: (value) => {
        session.state.tokenInput = value
      },
      onSubmit: () => {
        void session.submitLogin()
      },
    },
    (root) =>
      Input.Field(root, { x, y: inner.y + 3, columns: width, rows: 1 }, (field) => {
        const shown = session.state.tokenInput
          ? "•".repeat(Math.min(width, session.state.tokenInput.length))
          : ""
        const placeholder = shown ? "" : "vercel_..."
        text(
          field.frame,
          field.rect.x,
          field.rect.y,
          truncate(shown || placeholder, width),
          shown ? field.style : { ...field.theme.muted, bg: SURFACE },
          field.rect,
        )
        if (field.focused) {
          const cursor = Math.min(width - 1, session.state.tokenInput.length)
          field.frame.cursor = { x: field.rect.x + Math.max(0, cursor), y: field.rect.y }
        }
      }),
  )
  if (session.state.loginError) {
    text(frame, x, inner.y + 5, truncate(session.state.loginError, width), {
      ...frame.theme.destructive,
      bg: SURFACE,
    })
  } else if (session.state.loginBusy) {
    text(frame, x, inner.y + 5, "Checking the token…", { fg: MUTED, bg: SURFACE })
  }
  text(frame, x, inner.y + inner.rows - 1, truncate("Enter continue   Ctrl+C quit", width), {
    fg: MUTED,
    bg: SURFACE,
  })
}

export { drawLogin }
