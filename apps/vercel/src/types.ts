/** @experimental */
interface UserInfo {
  id: string
  username: string
  name: string
  defaultTeamId: string | null
}

/** @experimental */
interface StatusCheck {
  id: string
  readyState: string
}

/** @experimental */
interface DeploymentSummary {
  id: string
  url: string
  readyState: string
  createdAt: number
  target: string | null
  commitSha: string | null
  commitMessage: string | null
  creator: string | null
}

/** @experimental */
interface ProjectRow {
  id: string
  name: string
  accountId: string
  framework: string | null
  gitUrl: string | null
  checks: StatusCheck[]
  production: DeploymentSummary | null
}

/** @experimental */
interface AnalyticsCard {
  visitors: number | null
  pageviews: number | null
  error: string
}

/** @experimental */
interface ObservabilityCard {
  errors: number | null
  error: string
}

/** @experimental */
interface DomainsCard {
  names: string[]
  error: string
}

/** @experimental */
interface OverviewData {
  project: ProjectRow
  production: DeploymentSummary | null
  productionError: string
  analytics: AnalyticsCard
  observability: ObservabilityCard
  domains: DomainsCard
}

/** @experimental */
type Screen = "login" | "projects" | "overview"

/** @experimental */
interface AppState {
  screen: Screen
  tokenInput: string
  loginError: string
  loginBusy: boolean
  user: UserInfo | null
  teamId: string | null
  teamName: string
  projects: ProjectRow[]
  projectsError: string
  projectsLoading: boolean
  query: string
  highlightedProject: string
  overview: OverviewData | null
  overviewLoading: boolean
  menuOpen: boolean
  notice: string
}

export {
  type AnalyticsCard,
  type AppState,
  type DeploymentSummary,
  type DomainsCard,
  type ObservabilityCard,
  type OverviewData,
  type ProjectRow,
  type Screen,
  type StatusCheck,
  type UserInfo,
}
