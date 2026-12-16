/**
 * Sidebar navigation feature flags.
 * Edit NAV_FEATURE_FLAGS to enable pages — see feature-flag.md.
 * Per-email disables: NAV_FEATURE_FLAG_EMAIL_DISABLES.
 * Future: resolve flags via PostHog in isNavFeatureEnabled().
 */

export type NavFeatureFlagId =
  | "nav.briefing"
  | "nav.ledger"
  | "nav.dashboard"
  | "nav.workflow"
  | "nav.qa"
  | "nav.code_analysis"
  | "nav.delivery_analysis"
  | "nav.productivity"
  | "nav.ai"
  | "nav.observability"
  | "nav.devops"
  | "nav.incidents"
  | "nav.recommendations"
  | "nav.approvals"
  | "nav.governance"
  | "nav.audit"
  | "nav.agent_threads"
  | "nav.integrations"
  | "nav.admin"
  | "nav.settings"
  | "nav.agents"
  | "nav.mvp_launchpad"
  | "nav.mvp_new";

/** Toggle nav pages here. Set to false to hide a route from nav and block direct access. */
export const NAV_FEATURE_FLAGS: Record<NavFeatureFlagId, boolean> = {
  "nav.briefing": true,
  "nav.ledger": true,
  "nav.dashboard": true,
  "nav.workflow": false,
  "nav.qa": true,
  "nav.code_analysis": true,
  "nav.delivery_analysis": true,
  "nav.productivity": true,
  "nav.ai": true,
  "nav.observability": false,
  "nav.devops": false,
  "nav.incidents": false,
  "nav.recommendations": false,
  "nav.approvals": true,
  "nav.governance": true,
  "nav.audit": true,
  "nav.agent_threads": false,
  "nav.integrations": true,
  "nav.admin": false,
  "nav.settings": true,
  "nav.agents": true,
  "nav.mvp_launchpad": false,
  "nav.mvp_new": false,
};

/**
 * Per-email nav disables. Flags listed here are off for that user even when
 * globally enabled in NAV_FEATURE_FLAGS (hides tabs and blocks direct access).
 */
export const NAV_FEATURE_FLAG_EMAIL_DISABLES: Record<
  string,
  readonly NavFeatureFlagId[]
> = {
  "connexus@neoito.com": [
    "nav.ai",
    "nav.qa",
    "nav.governance",
    // Test-trust / AIDOS leftovers — not backed by Connexus GitHub/Jira evidence
    "nav.briefing",
    "nav.ledger",
    "nav.approvals",
    "nav.audit",
  ],
};

function normalizeEmail(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function isDisabledForEmail(
  id: NavFeatureFlagId,
  email?: string | null,
): boolean {
  const key = normalizeEmail(email);
  if (!key) return false;
  const disables = NAV_FEATURE_FLAG_EMAIL_DISABLES[key];
  return Boolean(disables?.includes(id));
}

const NAV_HREF_TO_FLAG: Record<string, NavFeatureFlagId> = {
  "/briefing": "nav.briefing",
  "/ledger": "nav.ledger",
  "/dashboard": "nav.dashboard",
  "/workflow": "nav.workflow",
  "/qa": "nav.qa",
  "/code-analysis": "nav.code_analysis",
  "/delivery-analysis": "nav.delivery_analysis",
  "/productivity": "nav.productivity",
  "/ai": "nav.ai",
  "/observability": "nav.observability",
  "/devops": "nav.devops",
  "/incidents": "nav.incidents",
  "/recommendations": "nav.recommendations",
  "/approvals": "nav.approvals",
  "/governance": "nav.governance",
  "/audit": "nav.audit",
  "/agent-threads": "nav.agent_threads",
  "/integrations": "nav.integrations",
  "/admin": "nav.admin",
  "/settings": "nav.settings",
  "/agents": "nav.agents",
};

/** Related routes not listed in the sidebar but tied to a nav flag */
const EXTRA_PATH_PREFIXES: { prefix: string; flag: NavFeatureFlagId }[] = [
  { prefix: "/releases", flag: "nav.briefing" },
  { prefix: "/standard", flag: "nav.briefing" },
  { prefix: "/certificate", flag: "nav.briefing" },
  { prefix: "/escapes", flag: "nav.briefing" },
  // Showcase leftovers — gate with briefing (disabled for Connexus), not Overview.
  { prefix: "/risk", flag: "nav.briefing" },
  { prefix: "/reports", flag: "nav.briefing" },
  { prefix: "/attention", flag: "nav.briefing" },
  { prefix: "/discovery", flag: "nav.governance" },
  { prefix: "/delivery-dna", flag: "nav.governance" },
];
export function isNavFeatureEnabled(
  id: NavFeatureFlagId,
  email?: string | null,
): boolean {
  if (!(NAV_FEATURE_FLAGS[id] ?? false)) return false;
  if (isDisabledForEmail(id, email)) return false;
  return true;
}

export function isNavHrefEnabled(
  href: string,
  email?: string | null,
): boolean {
  const flag = NAV_HREF_TO_FLAG[href];
  return flag ? isNavFeatureEnabled(flag, email) : true;
}

function resolvePathFlag(pathname: string): NavFeatureFlagId | null {
  // Exact match
  if (pathname in NAV_HREF_TO_FLAG) return NAV_HREF_TO_FLAG[pathname];
  // Prefix match — most specific (longest) match wins
  let best: NavFeatureFlagId | null = null;
  let bestLen = 0;
  for (const [prefix, flag] of Object.entries(NAV_HREF_TO_FLAG)) {
    if (
      (pathname === prefix || pathname.startsWith(prefix + "/")) &&
      prefix.length > bestLen
    ) {
      best = flag;
      bestLen = prefix.length;
    }
  }
  return best;
}

/** Whether a platform pathname is allowed under current nav flags */
export function isNavPathEnabled(
  pathname: string,
  email?: string | null,
): boolean {
  // Extra prefixes bypass NAV_HREF_TO_FLAG
  for (const { prefix, flag } of EXTRA_PATH_PREFIXES) {
    if (pathname.startsWith(prefix)) return isNavFeatureEnabled(flag, email);
  }
  const flag = resolvePathFlag(pathname);
  return flag ? isNavFeatureEnabled(flag, email) : true;
}

export function getDefaultLandingPath(): string {
  return "/dashboard";
}
