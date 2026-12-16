import {
  getAvailableMockAuthors,
  getAvailableMockRepos,
  getMockCodeAnalysisSnapshot,
} from "@/lib/store/mock/code-analysis-snapshot";
import {
  CONNEXUS_DEFAULT_AI_RISK_PCT,
  getConnexusAvailableAuthors,
  getConnexusAvailableRepos,
  getConnexusCodeAnalysisSnapshot,
} from "@/lib/store/mock/connexus-code-analysis-snapshot";
import type { CodeAnalysisData } from "@/lib/store/types";

export {
  getAvailableMockAuthors,
  getAvailableMockRepos,
  getMockCodeAnalysisSnapshot,
} from "@/lib/store/mock/code-analysis-snapshot";

export {
  getConnexusAvailableAuthors,
  getConnexusAvailableRepos,
  getConnexusCodeAnalysisSnapshot,
} from "@/lib/store/mock/connexus-code-analysis-snapshot";

/** TPT / default Code Analysis mock (legacy aidos-neo fixtures). */
export const mockCodeAnalysis: CodeAnalysisData = {
  snapshot: getMockCodeAnalysisSnapshot(),
  availableRepos: getAvailableMockRepos(),
  availableAuthors: getAvailableMockAuthors(),
  aiRiskPctByTeam: { WEB: 8, MOB: 4, DATA: 5, INFRA: 3 },
  defaultAiRiskPct: 6,
};

/** Connexus Code Analysis — Connexus-inc GitHub hottest branches + Sprint 40 PRs. */
export const connexusCodeAnalysis: CodeAnalysisData = {
  snapshot: getConnexusCodeAnalysisSnapshot({ range: "30d" }),
  availableRepos: getConnexusAvailableRepos(),
  availableAuthors: getConnexusAvailableAuthors(),
  aiRiskPctByTeam: { CONNEXUS: CONNEXUS_DEFAULT_AI_RISK_PCT },
  // Overridden again after regenerate if AI mix changes; keep in sync via generator export.
  defaultAiRiskPct: CONNEXUS_DEFAULT_AI_RISK_PCT,
};
