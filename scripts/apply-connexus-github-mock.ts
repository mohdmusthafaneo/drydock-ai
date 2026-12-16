/**
 * Replace Connexus GitHub-mocked Overview/productivity values with metrics
 * computed from /tmp/drydock-connexus-hottest/ANALYSIS (Sprint 40 GitHub pull).
 *
 * Run: npx tsx scripts/apply-connexus-github-mock.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type {
  AiAttribution,
  Contributor,
  ProductivityDerivedPack,
  ProductivityPullRequest,
  ProductivityReviewEvent,
  ProductivityTicketSprintStats,
} from "../src/lib/productivity/types";

const ROOT = resolve(import.meta.dirname, "..");
const ANALYSIS = "/tmp/drydock-connexus-hottest/ANALYSIS/github-metrics-sprint40.json";
const PRS_PATH = "/tmp/drydock-connexus-hottest/ANALYSIS/merged-prs-sprint40.json";

const OVERVIEW_PATH = resolve(ROOT, "src/lib/store/mock/connexus-overview-derived.ts");
const PRODUCTIVITY_PATH = resolve(ROOT, "src/lib/store/mock/productivity-derived.ts");
const INDEX_PATH = resolve(ROOT, "src/lib/store/mock/index.ts");

const SPRINTS = [
  { id: "40", start: "2026-10-21", end: "2026-11-20" },
  { id: "39", start: "2026-09-28", end: "2026-10-05" },
  { id: "38", start: "2026-09-16", end: "2026-09-23" },
  { id: "37", start: "2026-07-20", end: "2026-08-21" },
] as const;

function resolveAiPct(analysis: Analysis): number {
  const fromReport = analysis.sprint40?.pullRequests?.aiRiskPctProxy;
  return typeof fromReport === "number" && Number.isFinite(fromReport)
    ? fromReport
    : 33;
}

type Analysis = {
  generatedAt?: string;
  heatmap: {
    bucketed0to4: {
      Commits: number[];
      PRs: number[];
      Deployments: number[];
    };
  };
  dropInHeatmapRows: Array<{ label: string; cells: number[] }>;
  suggestedDimensionRepos: Array<{
    id: string;
    name: string;
    fullName: string;
    primaryBranch: string;
  }>;
  sprint40: {
    pullRequests: { aiRiskPctProxy: number };
  };
};

type EnrichedPr = {
  repo: string;
  number: number;
  title: string;
  user: string | null;
  merged_at: string;
  created_at: string;
  additions: number;
  deletions: number;
  html_url: string;
  firstReviewAt: string | null;
  reviewerLogins: string[];
  unreviewed: boolean;
  attribution: AiAttribution;
  cycleHours: number | null;
};

/** Replace Commits/PRs/Deployments only inside heatmaps whose dayLabels include Oct 21 (Sprint 40). */
function replaceSprint40Heatmaps(
  source: string,
  commits: number[],
  prs: number[],
  deploys: number[],
): string {
  const parts: string[] = [];
  const re = /"heatmap":\s*\{/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const start = m.index;
    let i = source.indexOf("{", start);
    let depth = 0;
    let end = -1;
    for (; i < source.length; i++) {
      const ch = source[i];
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (end < 0) break;
    const block = source.slice(start, end);
    parts.push(source.slice(last, start));
    if (block.includes('"Oct 21"')) {
      let next = block;
      next = next.replace(
        /("label": "Commits",\s*"cells":\s*)\[[^\]]*\]/,
        `$1${JSON.stringify(commits)}`,
      );
      next = next.replace(
        /("label": "PRs",\s*"cells":\s*)\[[^\]]*\]/,
        `$1${JSON.stringify(prs)}`,
      );
      next = next.replace(
        /("label": "Deployments",\s*"cells":\s*)\[[^\]]*\]/,
        `$1${JSON.stringify(deploys)}`,
      );
      parts.push(next);
    } else {
      parts.push(block);
    }
    last = end;
    re.lastIndex = end;
  }
  parts.push(source.slice(last));
  return parts.join("");
}

function patchOverview(analysis: Analysis) {
  let src = readFileSync(OVERVIEW_PATH, "utf8");
  const AI_PCT = resolveAiPct(analysis);
  const CODE_SCORE = Math.max(40, 100 - AI_PCT);
  const { Commits, PRs, Deployments } = analysis.heatmap.bucketed0to4;
  const syncAt = analysis.generatedAt ?? new Date().toISOString();

  src = src.replace(
    / \* (Non-Jira rows[\s\S]*?|GitHub heatmap[\s\S]*?)\n/,
    " * GitHub heatmap (Commits/PRs/Deployments) + AI risk from Connexus-inc installation " +
      "analysis (Sprint 40, hottest branches). Compliance remains mocked.\n",
  );
  src = src.replace(
    /"lastSyncAt": "[^"]+"/,
    `"lastSyncAt": ${JSON.stringify(syncAt)}`,
  );

  src = replaceSprint40Heatmaps(src, Commits, PRs, Deployments);

  src = src.replace(/"ai": \d+/g, `"ai": ${AI_PCT}`);
  src = src.replace(
    /"title": "AI code risk at \d+%"/g,
    `"title": "AI code risk at ${AI_PCT}%"`,
  );
  src = src.replace(
    /"subtitle": "No high-risk areas"/g,
    `"subtitle": "From merged-PR title/body markers"`,
  );
  src = src.replace(
    /("id": "ai",[\s\S]*?"tone": )"(success|warning)"/g,
    `$1"warning"`,
  );
  src = src.replace(
    /"footnote": "\d+% AI risk · (mock|GitHub)"/g,
    `"footnote": "${AI_PCT}% AI risk · GitHub"`,
  );
  src = src.replace(
    /"id": "code",\s*"name": "Code",\s*"score": \d+,\s*"delta": -?\d+,/g,
    `"id": "code",\n        "name": "Code",\n        "score": ${CODE_SCORE},\n        "delta": -18,`,
  );
  src = src.replace(
    /("footnote": "\d+% AI risk · GitHub",\s*"progress": )\d+(,\s*"tone": )"[^"]+"/g,
    `$1${CODE_SCORE}$2"steady"`,
  );

  writeFileSync(OVERVIEW_PATH, src);
  console.log(`Patched overview heatmap + AI risk (${AI_PCT}%) → ${OVERVIEW_PATH}`);
}

function initials(name: string): string {
  const parts = name.replace(/\[bot\]/gi, "").split(/[\s._-]+/).filter(Boolean);
  return parts
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || "??";
}

function displayNameFromLogin(login: string): string {
  if (login === "cursor[bot]") return "Cursor Bot";
  return login
    .replace(/\[bot\]$/i, " Bot")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function sprintForMergedAt(mergedAt: string): string {
  const day = mergedAt.slice(0, 10);
  for (const s of SPRINTS) {
    if (day >= s.start && day <= s.end) return s.id;
  }
  return "40";
}

function extractJiraKeys(title: string, body = ""): string[] {
  const text = `${title}\n${body}`;
  const keys = text.match(/\bCX-\d+\b/gi) ?? [];
  return [...new Set(keys.map((k) => k.toUpperCase()))];
}

function buildProductivity(prs: EnrichedPr[]): ProductivityDerivedPack {
  const loginSet = new Set<string>();
  for (const pr of prs) {
    if (pr.user) loginSet.add(pr.user);
    for (const r of pr.reviewerLogins) loginSet.add(r);
  }

  // Prefer authors with merges; keep active reviewers too
  const contributors: Contributor[] = [...loginSet]
    .sort((a, b) => a.localeCompare(b))
    .map((login) => ({
      id: `cx-${login.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase()}`,
      displayName: displayNameFromLogin(login),
      githubHandle: login,
      jiraName: displayNameFromLogin(login),
      teamKey: "CONNEXUS",
      avatarInitials: initials(displayNameFromLogin(login)),
    }));

  const byHandle = new Map(contributors.map((c) => [c.githubHandle, c]));

  const pullRequests: ProductivityPullRequest[] = [];
  const reviewEvents: ProductivityReviewEvent[] = [];
  let reviewSeq = 0;

  const issuesResolvedByContributor: Record<string, string[]> = {};
  const issuesResolvedByContributorSprint: Record<
    string,
    Record<string, string[]>
  > = {};
  const ticketStatsByContributorSprint: Record<
    string,
    Record<string, ProductivityTicketSprintStats>
  > = {};

  for (const c of contributors) {
    issuesResolvedByContributor[c.id] = [];
    issuesResolvedByContributorSprint[c.id] = {};
    ticketStatsByContributorSprint[c.id] = {};
    for (const s of SPRINTS) {
      issuesResolvedByContributorSprint[c.id]![s.id] = [];
      ticketStatsByContributorSprint[c.id]![s.id] = {
        ticketsWorkedOn: 0,
        storyPointsCompleted: 0,
        ticketsSkipped: 0,
        storyPointsSkipped: 0,
      };
    }
  }

  for (const pr of prs) {
    if (!pr.user || !pr.merged_at) continue;
    const author = byHandle.get(pr.user);
    if (!author) continue;
    const sprintId = sprintForMergedAt(pr.merged_at);
    const jiraKeys = extractJiraKeys(pr.title);
    const reviewerIds = pr.reviewerLogins
      .map((l) => byHandle.get(l)?.id)
      .filter((id): id is string => Boolean(id) && id !== author.id);

    const prId = `pr-connexus-${pr.repo}-${pr.number}`;
    pullRequests.push({
      id: prId,
      number: pr.number,
      title: pr.title,
      url: pr.html_url,
      repo: pr.repo,
      authorId: author.id,
      teamKey: "CONNEXUS",
      sprintId,
      openedAt: pr.created_at,
      firstReviewAt: pr.firstReviewAt,
      mergedAt: pr.merged_at,
      reviewerIds,
      additions: pr.additions ?? 0,
      deletions: pr.deletions ?? 0,
      attribution: pr.attribution ?? "human_only",
      jiraKeys,
      unreviewed: pr.unreviewed || reviewerIds.length === 0,
    });

    for (const reviewerId of reviewerIds) {
      reviewSeq += 1;
      const reviewedAt =
        pr.firstReviewAt ??
        new Date(Date.parse(pr.created_at) + 3600 * 1000).toISOString();
      const turnaroundHours = Math.max(
        0.1,
        (Date.parse(reviewedAt) - Date.parse(pr.created_at)) / 3600000,
      );
      reviewEvents.push({
        id: `rev-connexus-${reviewSeq}`,
        pullRequestId: prId,
        reviewerId,
        teamKey: "CONNEXUS",
        sprintId,
        reviewedAt,
        turnaroundHours,
      });
    }

    for (const key of jiraKeys) {
      const list = issuesResolvedByContributor[author.id]!;
      if (!list.includes(key)) list.push(key);
      const sprintList = issuesResolvedByContributorSprint[author.id]![sprintId]!;
      if (!sprintList.includes(key)) sprintList.push(key);
    }

    const stats = ticketStatsByContributorSprint[author.id]![sprintId]!;
    stats.ticketsWorkedOn += 1;
    // No reliable SP from GitHub — leave story points at 0 unless Jira key present
    if (jiraKeys.length) {
      stats.storyPointsCompleted += jiraKeys.length;
    }
  }

  return {
    orgKey: "connexus",
    projectKey: "CX",
    contributors,
    pullRequests,
    reviewEvents,
    issuesResolvedByContributor,
    issuesResolvedByContributorSprint,
    ticketStatsByContributorSprint,
  };
}

function serialize(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

function patchProductivity(pack: ProductivityDerivedPack) {
  const src = readFileSync(PRODUCTIVITY_PATH, "utf8");
  const marker = "export const CONNEXUS_PRODUCTIVITY_DERIVED = ";
  const idx = src.indexOf(marker);
  if (idx < 0) throw new Error("CONNEXUS_PRODUCTIVITY_DERIVED not found");
  const tptPart = src.slice(0, idx);
  const next = `${tptPart}${marker}${serialize(pack)} as const satisfies ProductivityDerivedPack;\n`;
  writeFileSync(PRODUCTIVITY_PATH, next);
  console.log(
    `Rewrote Connexus productivity: ${pack.contributors.length} contributors, ${pack.pullRequests.length} PRs, ${pack.reviewEvents.length} reviews`,
  );
}

function patchRepos(analysis: Analysis) {
  let src = readFileSync(INDEX_PATH, "utf8");
  const repos = analysis.suggestedDimensionRepos
    // Prefer the active product repos first
    .filter((r) =>
      [
        "connexus-web-api",
        "connexus-web-client",
        "connexus-qa-automation",
        "file_conversion-service",
        "connexus-ai-contract-processor",
        "bulk-upload-service-api",
        "sow-ai-processor",
      ].includes(r.id),
    );
  const reposLit = repos
    .map(
      (r) =>
        `  {\n    id: ${JSON.stringify(r.id)},\n    name: ${JSON.stringify(r.name)},\n    fullName: ${JSON.stringify(r.fullName)},\n  }`,
    )
    .join(",\n");

  src = src.replace(
    /const CONNEXUS_REPOS = \[[\s\S]*?\] as const;/,
    `const CONNEXUS_REPOS = [\n${reposLit},\n] as const;`,
  );

  src = src.replace(
    /const CONNEXUS_SERVICES = \[[\s\S]*?\] as const;/,
    `const CONNEXUS_SERVICES = [
  { id: "connexus-web-api", name: "connexus-web-api" },
  { id: "connexus-web-client", name: "connexus-web-client" },
] as const;`,
  );

  writeFileSync(INDEX_PATH, src);
  console.log(`Updated CONNEXUS_REPOS (${repos.length}) in mock/index.ts`);
}

function main() {
  const analysis = JSON.parse(readFileSync(ANALYSIS, "utf8")) as Analysis;
  const prs = JSON.parse(readFileSync(PRS_PATH, "utf8")) as EnrichedPr[];
  const AI_PCT = resolveAiPct(analysis);
  const CODE_SCORE = Math.max(40, 100 - AI_PCT);

  patchOverview(analysis);
  const pack = buildProductivity(prs);
  patchProductivity(pack);
  patchRepos(analysis);

  console.log(
    JSON.stringify(
      {
        aiPct: AI_PCT,
        codeScore: CODE_SCORE,
        heatmap: analysis.heatmap.bucketed0to4,
        productivityPrs: pack.pullRequests.length,
        contributors: pack.contributors.map((c) => c.githubHandle).slice(0, 12),
      },
      null,
      2,
    ),
  );
}

main();
