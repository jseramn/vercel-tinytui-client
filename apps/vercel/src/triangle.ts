import { createCanvas, createSpring, drawCanvas, type Frame, type Rect, text } from "tui"
import { MARK, SIDEBAR } from "./theme.ts"

const WHITE = 0xffffff
const EDGE = 0xc4c4c4
const DIM = 0x737373

const canvas = createCanvas("blocks")
const scale = createSpring(1, { stiffness: 90, damping: 12, mass: 1 })

function shade(light: number) {
  const t = Math.max(0, Math.min(1, light))
  const value = Math.round(48 + t * 207)
  return (value << 16) | (value << 8) | value
}

function fillTriangle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  color: number,
) {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)))
  const maxX = Math.min(canvas.width - 1, Math.ceil(Math.max(ax, bx, cx)))
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)))
  const maxY = Math.min(canvas.height - 1, Math.ceil(Math.max(ay, by, cy)))
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  if (area > -0.0001 && area < 0.0001) {
    return
  }
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5
      const py = y + 0.5
      const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area
      const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area
      const w2 = 1 - w0 - w1
      if (w0 >= -0.04 && w1 >= -0.04 && w2 >= -0.04) {
        canvas.set(x, y, color)
      }
    }
  }
}

function drawFace2d(zoom: number, sway: number) {
  const w = canvas.width
  const h = canvas.height
  const cx = (w - 1) / 2
  const top = Math.max(0.15, 0.08 * h)
  const bot = h - 0.15
  const half = Math.max(1.2, (w * 0.48 - 0.2) * zoom)
  const apex = cx + sway * Math.max(0.4, w * 0.16)
  const left = cx - half
  const right = cx + half
  fillTriangle(apex, top, left, bot, right, bot, WHITE)
  canvas.line(apex, top, left, bot, EDGE)
  canvas.line(left, bot, right, bot, EDGE)
  canvas.line(right, bot, apex, top, EDGE)
}

function drawFace3d(zoom: number, yaw: number, nod: number) {
  const cosY = Math.cos(yaw)
  const sinY = Math.sin(yaw)
  const cosX = Math.cos(nod)
  const sinX = Math.sin(nod)
  const size = Math.min(canvas.width * 0.28, canvas.height * 0.72) * zoom
  const cx = canvas.width / 2
  const cy = canvas.height / 2 + canvas.height * 0.06
  const verts = [0, 1, 0, -0.9, -0.52, 0, 0.9, -0.52, 0]
  const px = [0, 0, 0]
  const py = [0, 0, 0]
  const pz = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    const x0 = verts[i * 3] ?? 0
    const y0 = verts[i * 3 + 1] ?? 0
    const z0 = verts[i * 3 + 2] ?? 0
    const y1 = y0 * cosX - z0 * sinX
    const z1 = y0 * sinX + z0 * cosX
    const x2 = x0 * cosY + z1 * sinY
    const z2 = -x0 * sinY + z1 * cosY
    const depth = 2.2 + z2
    const f = size / Math.max(0.4, depth)
    px[i] = cx + x2 * f
    py[i] = cy - y1 * f
    pz[i] = z2
  }
  const ax = px[0] ?? 0
  const ay = py[0] ?? 0
  const bx = px[1] ?? 0
  const by = py[1] ?? 0
  const cx2 = px[2] ?? 0
  const cy2 = py[2] ?? 0
  const ux = bx - ax
  const uz = (pz[1] ?? 0) - (pz[0] ?? 0)
  const vx = cx2 - ax
  const vz = (pz[2] ?? 0) - (pz[0] ?? 0)
  const ny = uz * vx - ux * vz
  const facing = (bx - ax) * (cy2 - ay) - (by - ay) * (cx2 - ax)
  const lit = 0.28 + 0.72 * Math.min(1, Math.abs(ny) * 1.4 + 0.25)
  fillTriangle(ax, ay, bx, by, cx2, cy2, facing >= 0 ? shade(lit) : shade(lit * 0.4))
  const line = facing >= 0 ? WHITE : DIM
  canvas.line(ax, ay, bx, by, line)
  canvas.line(bx, by, cx2, cy2, facing >= 0 ? EDGE : DIM)
  canvas.line(cx2, cy2, ax, ay, line)
}

/**
 * The Vercel triangle in cells. Springs scale it in; a small rect gets a 2D mark that sways,
 * a larger rect a projected 3D face. A GIF, sixel, or kitty-graphics clip is not available.
 * @experimental
 */
function drawTriangle(frame: Frame, rect: Rect) {
  if (rect.columns < 2 || rect.rows < 1) {
    return
  }
  scale.to(1 + Math.sin(frame.time / 780) * 0.1)
  const zoom = scale.update(frame)
  canvas.resize(rect.columns, rect.rows)
  const yaw = frame.time / 880
  const nod = Math.sin(frame.time / 1600) * 0.34
  const sway = Math.sin(frame.time / 900)
  if (canvas.height >= 10 && canvas.width >= 8) {
    drawFace3d(zoom, yaw, nod)
  } else {
    drawFace2d(zoom, sway)
  }
  drawCanvas(frame, rect, canvas)
  frame.animate()
}

/**
 * The dashboard team mark: one cell, the Vercel triangle, on the same row as the name.
 * @experimental
 */
function drawMark(frame: Frame, x: number, y: number, bg: `#${string}` = SIDEBAR) {
  text(frame, x, y, "▲", { fg: MARK, bg, bold: true })
}

export { drawMark, drawTriangle }
