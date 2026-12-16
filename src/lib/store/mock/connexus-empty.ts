/**
 * Empty / honest stubs for Connexus slices that are not backed by
 * GitHub, Jira (90d), or PR/GitHub-derived AI attribution.
 */
import type {
  ApprovalsData,
  AttentionData,
  AuditData,
  BriefingData,
  CertificateData,
  EscapesData,
  GovernanceData,
  LedgerData,
  ObservabilityData,
  QaData,
  ReleasesData,
  ReportsData,
  RiskData,
  StandardData,
} from "@/lib/store/types";

export const EMPTY_ATTENTION: AttentionData = { items: [] };

export const EMPTY_APPROVALS: ApprovalsData = {
  pending: [],
  hero: {
    headline: "No pending approvals",
    subcopy: "Approvals are not wired to Connexus Jira/GitHub evidence yet.",
  },
  decisionHistory: [],
};

export const EMPTY_LEDGER: LedgerData = {
  asOf: new Date().toISOString(),
  repositoriesAnalyzed: 0,
  runsAnalyzed: 0,
  totalTests: 0,
  trustedCount: 0,
  untrustedCount: 0,
  sinceLastReleaseLabel: "—",
  blindSpots: [],
  buckets: [],
};

export const EMPTY_BRIEFING: BriefingData = {
  asOf: new Date().toISOString(),
  queueMinutes: 0,
  silence: true,
  nextReleaseLabel: "—",
  demotedCount: 0,
  demotedSummary: "No test-trust briefing for Connexus — ledger data is not connected.",
  findings: [],
  ledger: EMPTY_LEDGER,
};

export const EMPTY_CERTIFICATE: CertificateData = {
  release: null,
  verifiedCount: 0,
  unverifiedCount: 0,
  unreliableCount: 0,
  totalTests: 0,
  escapeCount: 0,
  signed: null,
};

export const EMPTY_STANDARD: StandardData = { patterns: [] };

export const EMPTY_ESCAPES: EscapesData = { items: [] };

export const EMPTY_QA: QaData = {
  view: null,
  empty: true,
  suiteHealth: null,
};

export const EMPTY_OBSERVABILITY: ObservabilityData = {
  snapshot: null,
  availableServiceScopes: [],
};

export const EMPTY_GOVERNANCE: GovernanceData = {
  findings: [],
  summary: null,
  hasDna: false,
  dnaSummary: null,
};

export const EMPTY_RELEASES: ReleasesData = { items: [], byId: {} };

export const EMPTY_AUDIT: AuditData = { logs: [] };

export const EMPTY_REPORTS: ReportsData = {
  available: false,
  title: "Reports",
  description: "No Connexus report pack — only Jira and GitHub evidence is loaded.",
  sections: [],
};

export const EMPTY_RISK: RiskData = {
  available: false,
  title: "Release risk",
  description: "No separate risk pack — use Delivery and Code for evidence.",
  items: [],
};
