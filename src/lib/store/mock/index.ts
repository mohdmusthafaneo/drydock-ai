import type { AppData } from "@/lib/store/types";
import { buildMockDimensions } from "@/lib/store/mock/dimensions";
import { buildMockOverviewFromDerived } from "@/lib/store/mock/overview";
import { mockAttention } from "@/lib/store/mock/attention";
import { mockApprovals } from "@/lib/store/mock/approvals";
import { mockLedger } from "@/lib/store/mock/ledger";
import { mockBriefing } from "@/lib/store/mock/briefing";
import { mockCertificate } from "@/lib/store/mock/certificate";
import { mockStandard } from "@/lib/store/mock/standard";
import { mockEscapes } from "@/lib/store/mock/escapes";
import { mockQa } from "@/lib/store/mock/qa";
import {
  connexusCodeAnalysis,
  mockCodeAnalysis,
} from "@/lib/store/mock/code-analysis";
import { buildMockDeliveryAnalysisFromDerived } from "@/lib/store/mock/delivery-analysis";
import { buildMockProductivityForOrg } from "@/lib/store/mock/productivity";
import { mockObservability } from "@/lib/store/mock/observability";
import { mockGovernance } from "@/lib/store/mock/governance";
import { mockReleases } from "@/lib/store/mock/releases";
import { buildMockIntegrations } from "@/lib/store/mock/integrations";
import { mockAudit } from "@/lib/store/mock/audit";
import {
  buildMockSettings,
  CONNEXUS_SETTINGS_MEMBERS,
} from "@/lib/store/mock/settings";
import { mockReports } from "@/lib/store/mock/reports";
import { mockRisk } from "@/lib/store/mock/risk";
import {
  EMPTY_APPROVALS,
  EMPTY_ATTENTION,
  EMPTY_AUDIT,
  EMPTY_BRIEFING,
  EMPTY_CERTIFICATE,
  EMPTY_ESCAPES,
  EMPTY_GOVERNANCE,
  EMPTY_LEDGER,
  EMPTY_OBSERVABILITY,
  EMPTY_QA,
  EMPTY_RELEASES,
  EMPTY_REPORTS,
  EMPTY_RISK,
  EMPTY_STANDARD,
} from "@/lib/store/mock/connexus-empty";
import { sanitizeConnexusAppData } from "@/lib/store/mock/sanitize-connexus";
import { TPT_OVERVIEW_DERIVED } from "@/lib/store/mock/tpt-overview-derived";
import { CONNEXUS_OVERVIEW_DERIVED } from "@/lib/store/mock/connexus-overview-derived";
import type { OverviewDerivedPack } from "@/lib/store/mock/overview-derived";

export const TPT_DEMO_EMAIL = "tpt@neoito.com";
export const CONNEXUS_DEMO_EMAIL = "connexus@neoito.com";

const TPT_PACK = TPT_OVERVIEW_DERIVED as unknown as OverviewDerivedPack;
const CONNEXUS_PACK =
  CONNEXUS_OVERVIEW_DERIVED as unknown as OverviewDerivedPack;

const CONNEXUS_REPOS = [
  {
    id: "connexus-web-api",
    name: "connexus-web-api",
    fullName: "Connexus-inc/connexus-web-api",
  },
  {
    id: "connexus-web-client",
    name: "connexus-web-client",
    fullName: "Connexus-inc/connexus-web-client",
  },
  {
    id: "connexus-ai-contract-processor",
    name: "connexus-ai-contract-processor",
    fullName: "Connexus-inc/connexus-ai-contract-processor",
  },
  {
    id: "bulk-upload-service-api",
    name: "bulk-upload-service-api",
    fullName: "Connexus-inc/bulk-upload-service-api",
  },
  {
    id: "sow-ai-processor",
    name: "sow-ai-processor",
    fullName: "Connexus-inc/sow-ai-processor",
  },
  {
    id: "file_conversion-service",
    name: "file_conversion-service",
    fullName: "Connexus-inc/file_conversion-service",
  },
  {
    id: "connexus-qa-automation",
    name: "connexus-qa-automation",
    fullName: "Connexus-inc/connexus-qa-automation",
  },
] as const;

const CONNEXUS_SERVICES = [
  { id: "connexus-web-api", name: "connexus-web-api" },
  { id: "connexus-web-client", name: "connexus-web-client" },
] as const;

function assembleSeed(input: {
  org: AppData["org"];
  user: AppData["user"];
  derived: OverviewDerivedPack;
  dimensions: AppData["dimensions"];
  settings: AppData["settings"];
  productivityOrg: "tpt" | "connexus";
  codeAnalysis: AppData["codeAnalysis"];
}): AppData {
  const isConnexus = input.productivityOrg === "connexus";
  return {
    meta: {
      lastSyncAt: input.derived.lastSyncAt,
    },
    org: input.org,
    user: input.user,
    dimensions: input.dimensions,
    overview: buildMockOverviewFromDerived(input.derived),
    attention: isConnexus ? EMPTY_ATTENTION : mockAttention,
    approvals: isConnexus ? EMPTY_APPROVALS : mockApprovals,
    ledger: isConnexus ? EMPTY_LEDGER : mockLedger,
    briefing: isConnexus ? EMPTY_BRIEFING : mockBriefing,
    certificate: isConnexus ? EMPTY_CERTIFICATE : mockCertificate,
    standard: isConnexus ? EMPTY_STANDARD : mockStandard,
    escapes: isConnexus ? EMPTY_ESCAPES : mockEscapes,
    qa: isConnexus ? EMPTY_QA : mockQa,
    codeAnalysis: input.codeAnalysis,
    deliveryAnalysis: buildMockDeliveryAnalysisFromDerived(input.derived),
    productivity: buildMockProductivityForOrg(input.derived, input.productivityOrg),
    observability: isConnexus ? EMPTY_OBSERVABILITY : mockObservability,
    governance: isConnexus ? EMPTY_GOVERNANCE : mockGovernance,
    releases: isConnexus ? EMPTY_RELEASES : mockReleases,
    integrations: buildMockIntegrations(input.derived, {
      includeObservabilityConnectors: !isConnexus,
    }),
    audit: isConnexus ? EMPTY_AUDIT : mockAudit,
    settings: input.settings,
    reports: isConnexus ? EMPTY_REPORTS : mockReports,
    risk: isConnexus ? EMPTY_RISK : mockRisk,
  };
}

/** TPT Platform Overview mock (Jira TP export). */
export function seedTptAppData(): AppData {
  return assembleSeed({
    org: { id: "org-tpt", name: "TPT Platform" },
    user: { name: "Krishna Nair", greetingName: "Krishna", role: "ORG_ADMIN" },
    derived: TPT_PACK,
    dimensions: buildMockDimensions(TPT_PACK),
    settings: buildMockSettings(TPT_PACK),
    productivityOrg: "tpt",
    codeAnalysis: mockCodeAnalysis,
  });
}

/** Connexus Overview mock (Jira CX export, single team). */
export function seedConnexusAppData(): AppData {
  const seed = assembleSeed({
    org: { id: "org-connexus", name: "Connexus" },
    user: {
      name: "Connexus Admin",
      greetingName: "Connexus",
      role: "ORG_ADMIN",
    },
    derived: CONNEXUS_PACK,
    dimensions: buildMockDimensions(CONNEXUS_PACK, {
      repos: [...CONNEXUS_REPOS],
      services: [...CONNEXUS_SERVICES],
    }),
    settings: buildMockSettings(CONNEXUS_PACK, CONNEXUS_SETTINGS_MEMBERS),
    productivityOrg: "connexus",
    codeAnalysis: connexusCodeAnalysis,
  });
  return sanitizeConnexusAppData(seed);
}

/**
 * Pick the demo mock pack by login email.
 * Unknown accounts keep the TPT seed (backward compatible).
 */
export function resolveMockSeed(input: { email: string }): AppData {
  const email = input.email.trim().toLowerCase();
  if (email === CONNEXUS_DEMO_EMAIL) {
    return seedConnexusAppData();
  }
  return seedTptAppData();
}

/** @deprecated Prefer resolveMockSeed / seedTptAppData. */
export function seedAppData(): AppData {
  return seedTptAppData();
}

export { MOCK_DIMENSIONS, OVERVIEW_LAST_SYNC_AT } from "@/lib/store/mock/dimensions";
export { buildMockOverview } from "@/lib/store/mock/overview";
