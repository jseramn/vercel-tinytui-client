# vercel-tui 0.1.1

A Vercel dashboard in the terminal, built with [vercel-labs/tui](https://github.com/vercel-labs/tui). This cut redraws the vercel.com dashboard in cells: the team sidebar, the All Projects list, and a project's Overview. It is not a generic table of the same API fields.

One process talks HTTP with a token. It does not shell out to the Vercel CLI on refresh.

## Open it

Needs Node.js 24 or later.

```console
$ pnpm install
$ node apps/vercel/src/main.ts
```

Or from this package:

```console
$ pnpm --filter vercel-tui start
```

A native binary:

```console
$ pnpm --filter vercel-tui build
$ ./build/vercel-tui
```

## Token

The TUI looks for a token in this order and skips login when it finds one:

1. `VERCEL_TOKEN`
2. `~/.config/vercel-tui/auth.json` (this app)
3. The Vercel CLI's `auth.json` (`~/.local/share/com.vercel.cli` on Linux)

If none of those exist, it asks for a token and stores it in `~/.config/vercel-tui/auth.json` (mode 0600). Create a token at [vercel.com/account/tokens](https://vercel.com/account/tokens). Team scope uses `VERCEL_ORG_ID` / `VERCEL_TEAM_ID`, then the CLI `currentTeam`.

## What's in this cut

- Login only when no token is on the machine, with the animated Vercel triangle
- Team sidebar from the dashboard capture: team name, Hobby, Find, Projects (selected) plus the rest of the nav as inert chrome, footer identity
- Main: All Projects, a centered Overview tab, Search Projects. List rows are two lines: logo, name, domain, and a status check
- Project Overview: the same sidebar with Overview selected, Production Deployment with Deployment / Domains / Status / Source, then Observability / Analytics / Domains cards
- ··· menu: Add Favorite, View Logs, Manage Domains, Transfer Project, Settings, Import Directory, View Git Repository

Out of this cut: Filter, Create New, Agent, Onboard Your Agent, Usage, Open in v0, Instant Rollback, Deployment Settings, the push-to-main banner, Active Branches, and opening any sidebar item except Projects.

## Triangle

The dashboard team mark is one green `▲` on the same row as the team name. Login still uses a filled triangle on a `createCanvas`, scaled in with `createSpring`. A true 3D GIF, sixel image, or kitty-graphics clip is not something tui can play in cells.

## Clocks

Animation frames never touch the network. Production deployment status updates while Overview is open (event stream when the API offers one, otherwise a poll that honors `Retry-After`). Names, domains, and the Analytics / Observability / Domains cards refresh on a 60s clock.

## Keys

| Key    | Action                                            |
| ------ | ------------------------------------------------- |
| Type   | Filter the project list, or paste a token         |
| Enter  | Open the highlighted project, or submit the token |
| Esc    | Back from Overview, or close the ··· menu         |
| Tab    | Move focus                                        |
| Ctrl+C | Quit                                              |
