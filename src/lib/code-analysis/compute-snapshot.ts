import type {
  AiAttribution,
  CodeAnalysisCommit,
  CodeAnalysisPullRequest,
  CodeAnalysisSnapshot,
  CodeAnalysisFilters,
  TimeRange,
  TrendBucket,
} from "@/lib/code-analysis/types";
import { hasNamedReviewer } from "@/lib/compliance/helpers";

const RANGE_LABELS: Record<TimeRange, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
};

const RANGE_MS: Record<TimeRange, number> = {
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
  "90d": 90 * 24 * 60 * 60 * 1000,
};

function isAiAttribution(a: AiAttribution): boolean {
  return a === "ai_assisted" || a === "ai_generated";
}

function buildAiRisk(
  prs: CodeAnalysisPullRequest[],
  kpis: CodeAnalysisSnapshot["kpis"],
): CodeAnalysisSnapshot["aiRisk"] {
  const highRiskCount = prs.filter((p) => p.riskLevel === "high").length;
  const unreviewedAiPrs = prs.filter(
    (p) => isAiAttribution(p.attribution) && !hasNamedReviewer(p),
  ).length;
  const unlinkedAiPrs = prs.filter(
    (p) => isAiAttribution(p.attribution) && (p.jiraKeys?.length ?? 0) === 0,
  ).length;
  const completionScores = prs
    .map((p) => p.completionScore)
    .filter((s): s is number => s != null);
  const avgCompletionScore =
    completionScores.length > 0
      ? Math.round(
          completionScores.reduce((sum, score) => sum + score, 0) /
            completionScores.length,
        )
      : null;

  return {
    aiLinesPct: kpis.aiLinesPct,
    highRiskCount,
    unreviewedAiPrs,
    unlinkedAiPrs,
    avgCompletionScore,
  };
}

function pct(numerator: number, denominator: number): number {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) : 0;
}

function computeKpis(
  prs: CodeAnalysisPullRequest[],
  commits: CodeAnalysisCommit[],
): CodeAnalysisSnapshot["kpis"] {
  // Prefer PR line attribution when PRs exist — matches the PR table badges.
  // Commit markers are often missing even when PR titles/bodies carry AI signals.
  const usePrLines = prs.length > 0;
  const totalLines = usePrLines
    ? prs.reduce((n, p) => n + p.linesAdded, 0)
    : commits.reduce((n, c) => n + c.additions, 0);
  const aiLines = usePrLines
    ? prs
        .filter((p) => isAiAttribution(p.attribution))
        .reduce((n, p) => n + p.linesAdded, 0)
    : commits
        .filter((c) => isAiAttribution(c.attribution))
        .reduce((n, c) => n + c.additions, 0);
  const aiCommits = commits.filter((c) => isAiAttribution(c.attribution)).length;
  const aiPrs = prs.filter((p) => isAiAttribution(p.attribution)).length;
  const highAiPrs = prs.filter((p) => isAiAttribution(p.attribution));
  const reviewedHighAi = highAiPrs.filter((p) => p.reviewCount > 0).length;

  return {
    aiLinesPct: pct(aiLines, totalLines),
    aiLinesPctDelta: 0,
    aiCommitsPct: pct(aiCommits, commits.length),
    aiCommitsPctDelta: 0,
    aiPrsPct: pct(aiPrs, prs.length),
    aiPrsPctDelta: 0,
    reviewCoverageOnAiPrsPct:
      highAiPrs.length > 0 ? pct(reviewedHighAi, highAiPrs.length) : 100,
  };
}

function applyKpiDeltas(
  current: CodeAnalysisSnapshot["kpis"],
  prior: CodeAnalysisSnapshot["kpis"],
): CodeAnalysisSnapshot["kpis"] {
  return {
    ...current,
    aiLinesPctDelta: current.aiLinesPct - prior.aiLinesPct,
    aiCommitsPctDelta: current.aiCommitsPct - prior.aiCommitsPct,
    aiPrsPctDelta: current.aiPrsPct - prior.aiPrsPct,
  };
}

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function startOfUtcWeek(d: Date): Date {
  const day = startOfUtcDay(d);
  const weekday = day.getUTCDay();
  const diff = weekday === 0 ? 6 : weekday - 1;
  day.setUTCDate(day.getUTCDate() - diff);
  return day;
}

function startOfUtcMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function trendBucketMeta(
  d: Date,
  range: TimeRange,
): { sortKey: string; label: string; sort: number } {
  if (range === "7d") {
    const start = startOfUtcDay(d);
    return {
      sortKey: start.toISOString(),
      label: start.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      sort: start.getTime(),
    };
  }
  if (range === "30d") {
    const start = startOfUtcWeek(d);
    return {
      sortKey: start.toISOString(),
      label: `Week of ${start.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`,
      sort: start.getTime(),
    };
  }
  const start = startOfUtcMonth(d);
  return {
    sortKey: start.toISOString(),
    label: start.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }),
    sort: start.getTime(),
  };
}

function buildTrend(
  commits: CodeAnalysisCommit[],
  prs: CodeAnalysisPullRequest[],
  range: TimeRange,
): TrendBucket[] {
  const byBucket = new Map<
    string,
    {
      label: string;
      sort: number;
      human_only: number;
      ai_assisted: number;
      ai_generated: number;
      commits: number;
      prs: number;
    }
  >();

  function ensureBucket(d: Date) {
    const { sortKey, label, sort } = trendBucketMeta(d, range);
    const existing = byBucket.get(sortKey);
    if (existing) return existing;
    const bucket = {
      label,
      sort,
      human_only: 0,
      ai_assisted: 0,
      ai_generated: 0,
      commits: 0,
      prs: 0,
    };
    byBucket.set(sortKey, bucket);
    return bucket;
  }

  for (const c of commits) {
    const bucket = ensureBucket(new Date(c.committedAt));
    bucket.commits += 1;
    if (c.attribution === "human_only" || c.attribution === "unknown") {
      bucket.human_only += c.additions;
    } else if (c.attribution === "ai_assisted") {
      bucket.ai_assisted += c.additions;
    } else {
      bucket.ai_generated += c.additions;
    }
  }

  for (const p of prs) {
    const bucket = ensureBucket(new Date(p.mergedAt));
    bucket.prs += 1;
  }

  return [...byBucket.values()]
    .sort((a, b) => a.sort - b.sort)
    .map((v) => ({
      bucket: v.label,
      human_only: v.human_only,
      ai_assisted: v.ai_assisted,
      ai_generated: v.ai_generated,
      commits: v.commits,
      prs: v.prs,
    }));
}

function computeMaintenanceCost(v: {
  changes: number;
  ai: number;
  total: number;
  aiTouches: number;
  unreviewedAiTouches: number;
}): number {
  const aiPct = v.total > 0 ? v.ai / v.total : 0;
  const unreviewedRatio =
    v.aiTouches > 0 ? v.unreviewedAiTouches / v.aiTouches : 0;
  return Math.round(v.changes * (0.3 + aiPct * 0.5 + unreviewedRatio * 0.2) * 10) / 10;
}

function buildAccountability(
  prs: CodeAnalysisPullRequest[],
  files: CodeAnalysisSnapshot["files"],
): CodeAnalysisSnapshot["accountability"] {
  const highRiskPrsWithoutReviewer = prs.filter(
    (p) =>
      isAiAttribution(p.attribution) &&
      (p.riskLevel === "high" || p.riskLevel === "medium") &&
      !hasNamedReviewer(p),
  ).length;
  const unnamedReviewerAiPrs = prs.filter(
    (p) => isAiAttribution(p.attribution) && (p.reviewers?.length ?? 0) === 0,
  ).length;
  const unownedHighCostPaths = files.filter(
    (f) =>
      f.maintenanceCost >= 8 &&
      (f.topContributors.length === 0 || f.topContributors.length > 2),
  ).length;

  return {
    highRiskPrsWithoutReviewer,
    unownedHighCostPaths,
    unnamedReviewerAiPrs,
  };
}

function buildFiles(
  commits: CodeAnalysisCommit[],
  prs: CodeAnalysisPullRequest[],
  repos: string[],
): CodeAnalysisSnapshot["files"] {
  const byPath = new Map<
    string,
    {
      repo: string;
      changes: number;
      ai: number;
      total: number;
      authors: Set<string>;
      reviewers: Set<string>;
      aiTouches: number;
      unreviewedAiTouches: number;
    }
  >();

  for (const pr of prs) {
    const prFiles = pr.files ?? [];
    const isAi = isAiAttribution(pr.attribution);
    const noReviewer = !hasNamedReviewer(pr);

    for (const file of prFiles) {
      const cur = byPath.get(file.path) ?? {
        repo: pr.repo,
        changes: 0,
        ai: 0,
        total: 0,
        authors: new Set<string>(),
        reviewers: new Set<string>(),
        aiTouches: 0,
        unreviewedAiTouches: 0,
      };
      cur.changes += 1;
      cur.total += file.additions;
      if (isAi) {
        cur.ai += file.additions;
        cur.aiTouches += 1;
        if (noReviewer) cur.unreviewedAiTouches += 1;
      }
      cur.authors.add(pr.author);
      for (const reviewer of pr.reviewers ?? []) {
        cur.reviewers.add(reviewer);
      }
      byPath.set(file.path, cur);
    }
  }

  if (byPath.size === 0) {
    for (const c of commits) {
      for (const signal of c.signals) {
        const match = signal.match(/^File:\s*(.+)$/);
        if (!match) continue;
        const path = match[1];
        const cur = byPath.get(path) ?? {
          repo: c.repo,
          changes: 0,
          ai: 0,
          total: 0,
          authors: new Set<string>(),
          reviewers: new Set<string>(),
          aiTouches: 0,
          unreviewedAiTouches: 0,
        };
        cur.changes += 1;
        cur.total += c.additions;
        if (isAiAttribution(c.attribution)) {
          cur.ai += c.additions;
          cur.aiTouches += 1;
        }
        cur.authors.add(c.author);
        byPath.set(path, cur);
      }
    }
  }

  return [...byPath.entries()]
    .map(([path, v]) => ({
      path,
      repo: v.repo,
      changeCount: v.changes,
      aiLinesPct: pct(v.ai, v.total),
      topContributors: [...v.authors].slice(0, 3),
      reviewers: [...v.reviewers].slice(0, 3),
      maintenanceCost: computeMaintenanceCost(v),
    }))
    .filter((f) => repos.includes(f.repo))
    .sort((a, b) => b.maintenanceCost - a.maintenanceCost || b.changeCount - a.changeCount)
    .slice(0, 12);
}

function buildGovernanceSignals(
  prs: CodeAnalysisPullRequest[],
  commits: CodeAnalysisCommit[],
  repos: string[],
  aiLinesPct: number,
): CodeAnalysisSnapshot["governanceSignals"] {
  const signals: CodeAnalysisSnapshot["governanceSignals"] = [];

  for (const pr of prs) {
    if (isAiAttribution(pr.attribution) && !hasNamedReviewer(pr)) {
      const reviewerGap =
        (pr.reviewers?.length ?? 0) === 0
          ? "no named approver"
          : "insufficient review coverage";
      signals.push({
        id: `sig-${pr.id}`,
        severity: pr.attribution === "ai_generated" ? "error" : "warning",
        title: "High-AI PR merged without review",
        description: `PR #${pr.number} had ${pr.confidence}% AI confidence with ${reviewerGap} before merge.`,
        entityLabel: `#${pr.number} · ${pr.title}`,
        entityUrl: pr.url,
        repo: pr.repo,
      });
    }

    if (pr.riskLevel === "high" && isAiAttribution(pr.attribution)) {
      const flags = pr.qualityFlags?.length
        ? pr.qualityFlags.join(", ")
        : "composite risk score";
      signals.push({
        id: `sig-risk-${pr.id}`,
        severity: "error",
        title: "High-risk AI code area",
        description: `PR #${pr.number} scored ${pr.riskScore ?? "—"}/100 risk (${flags}).`,
        entityLabel: `#${pr.number} · ${pr.title}`,
        entityUrl: pr.url,
        repo: pr.repo,
      });
    }

    if (
      isAiAttribution(pr.attribution) &&
      (pr.jiraKeys?.length ?? 0) === 0
    ) {
      signals.push({
        id: `sig-unlinked-${pr.id}`,
        severity: "warning",
        title: "AI change with no linked ticket",
        description: `PR #${pr.number} has no Jira key in branch, title, or body.`,
        entityLabel: `#${pr.number} · ${pr.title}`,
        entityUrl: pr.url,
        repo: pr.repo,
      });
    }
  }

  for (const c of commits) {
    if (c.attribution === "ai_generated" && c.additions > 500) {
      signals.push({
        id: `sig-commit-${c.sha}`,
        severity: "warning",
        title: "Large fully-AI commit",
        description: `Commit ${c.sha.slice(0, 7)} added ${c.additions} lines with ${c.confidence}% AI confidence.`,
        entityLabel: c.message.split("\n")[0].slice(0, 80),
        entityUrl: c.url,
        repo: c.repo,
      });
    }
  }

  if (aiLinesPct > 35) {
    signals.push({
      id: "sig-spike",
      severity: "info",
      title: "Elevated AI contribution",
      description: `${aiLinesPct}% of added lines are AI-attributed in this period.`,
      entityLabel: "Org-wide",
      repo: repos[0] ?? "—",
    });
  }

  const orgAvg = aiLinesPct;
  const repoStats = new Map<string, { ai: number; total: number }>();
  for (const c of commits) {
    const cur = repoStats.get(c.repo) ?? { ai: 0, total: 0 };
    cur.total += c.additions;
    if (isAiAttribution(c.attribution)) cur.ai += c.additions;
    repoStats.set(c.repo, cur);
  }
  for (const [repo, v] of repoStats) {
    const repoPct = pct(v.ai, v.total);
    if (orgAvg > 10 && repoPct > orgAvg * 2) {
      signals.push({
        id: `sig-outlier-${repo}`,
        severity: "info",
        title: "Repo AI outlier",
        description: `${repo} is at ${repoPct}% AI lines vs ${orgAvg}% org average.`,
        entityLabel: repo,
        repo,
      });
    }
  }

  return signals;
}

export function filterByTimeRange<T extends { committedAt?: string; mergedAt?: string }>(
  items: T[],
  range: TimeRange,
  dateField: "committedAt" | "mergedAt",
): T[] {
  const cutoff = Date.now() - RANGE_MS[range];
  return items.filter((item) => {
    const iso = item[dateField];
    if (!iso) return false;
    return new Date(iso).getTime() >= cutoff;
  });
}

export function filterPriorPeriod<T extends { committedAt?: string; mergedAt?: string }>(
  items: T[],
  range: TimeRange,
  dateField: "committedAt" | "mergedAt",
): T[] {
  const end = Date.now() - RANGE_MS[range];
  const start = end - RANGE_MS[range];
  return items.filter((item) => {
    const iso = item[dateField];
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= start && t < end;
  });
}

export function computeCodeAnalysisSnapshot(input: {
  prs: CodeAnalysisPullRequest[];
  commits: CodeAnalysisCommit[];
  range: TimeRange;
  repos: string[];
  priorPrs?: CodeAnalysisPullRequest[];
  priorCommits?: CodeAnalysisCommit[];
}): CodeAnalysisSnapshot {
  const { prs, commits, range, repos } = input;

  const attribution: CodeAnalysisSnapshot["attribution"] = {
    human_only: { count: 0, lines: 0 },
    ai_assisted: { count: 0, lines: 0 },
    ai_generated: { count: 0, lines: 0 },
    unknown: { count: 0, lines: 0 },
  };

  // Prefer PR classification for the attribution chart when PRs are present so
  // the donut matches PR-row badges (e.g. "Fully AI-generated · 86%").
  const attributionFromPrs = prs.length > 0;
  if (attributionFromPrs) {
    for (const p of prs) {
      attribution[p.attribution].count += 1;
      attribution[p.attribution].lines += p.linesAdded;
    }
  } else {
    for (const c of commits) {
      attribution[c.attribution].count += 1;
      attribution[c.attribution].lines += c.additions;
    }
  }

  const byRepoMap = new Map<string, { ai: number; total: number }>();
  if (attributionFromPrs) {
    for (const p of prs) {
      const cur = byRepoMap.get(p.repo) ?? { ai: 0, total: 0 };
      cur.total += p.linesAdded;
      if (isAiAttribution(p.attribution)) cur.ai += p.linesAdded;
      byRepoMap.set(p.repo, cur);
    }
  } else {
    for (const c of commits) {
      const cur = byRepoMap.get(c.repo) ?? { ai: 0, total: 0 };
      cur.total += c.additions;
      if (isAiAttribution(c.attribution)) cur.ai += c.additions;
      byRepoMap.set(c.repo, cur);
    }
  }

  const byAuthorMap = new Map<string, { ai: number; total: number; commits: number }>();
  if (attributionFromPrs) {
    // Author AI% from PRs; activity count is PR count (chart label: PRs).
    for (const p of prs) {
      const cur = byAuthorMap.get(p.author) ?? { ai: 0, total: 0, commits: 0 };
      cur.commits += 1;
      cur.total += p.linesAdded;
      if (isAiAttribution(p.attribution)) cur.ai += p.linesAdded;
      byAuthorMap.set(p.author, cur);
    }
  } else {
    for (const c of commits) {
      const cur = byAuthorMap.get(c.author) ?? { ai: 0, total: 0, commits: 0 };
      cur.commits += 1;
      cur.total += c.additions;
      if (isAiAttribution(c.attribution)) cur.ai += c.additions;
      byAuthorMap.set(c.author, cur);
    }
  }

  const toolMap = new Map<string, CodeAnalysisSnapshot["tools"][0]>();
  for (const pr of prs) {
    for (const tool of pr.tools) {
      const cur = toolMap.get(tool) ?? {
        name: tool,
        linesAttributed: 0,
        commitsAttributed: 0,
        prsAttributed: 0,
      };
      cur.prsAttributed += 1;
      cur.linesAttributed += pr.linesAdded;
      toolMap.set(tool, cur);
    }
  }
  for (const c of commits) {
    for (const tool of classifyToolsFromCommit(c)) {
      const cur = toolMap.get(tool) ?? {
        name: tool,
        linesAttributed: 0,
        commitsAttributed: 0,
        prsAttributed: 0,
      };
      cur.commitsAttributed += 1;
      cur.linesAttributed += c.additions;
      toolMap.set(tool, cur);
    }
  }

  let kpis = computeKpis(prs, commits);
  if (input.priorPrs && input.priorCommits) {
    const priorKpis = computeKpis(input.priorPrs, input.priorCommits);
    kpis = applyKpiDeltas(kpis, priorKpis);
  }

  const files = buildFiles(commits, prs, repos);

  return {
    generatedAt: new Date().toISOString(),
    rangeLabel: RANGE_LABELS[range],
    repos,
    kpis,
    attribution,
    trend: buildTrend(commits, prs, range),
    byRepo: [...byRepoMap.entries()]
      .map(([repo, v]) => ({
        repo,
        aiLinesPct: pct(v.ai, v.total),
        totalLines: v.total,
      }))
      .sort((a, b) => b.totalLines - a.totalLines),
    byAuthor: [...byAuthorMap.entries()]
      .map(([login, v]) => ({
        login,
        aiLinesPct: pct(v.ai, v.total),
        commits: v.commits,
      }))
      .sort((a, b) => b.commits - a.commits)
      .slice(0, 8),
    pullRequests: prs,
    commits,
    files,
    tools: [...toolMap.values()].sort((a, b) => b.linesAttributed - a.linesAttributed),
    governanceSignals: buildGovernanceSignals(prs, commits, repos, kpis.aiLinesPct),
    aiRisk: buildAiRisk(prs, kpis),
    accountability: buildAccountability(prs, files),
  };
}

function classifyToolsFromCommit(c: CodeAnalysisCommit): string[] {
  const tools: string[] = [];
  const text = c.signals.join(" ");
  if (/copilot/i.test(text)) tools.push("Copilot");
  if (/cursor/i.test(text)) tools.push("Cursor");
  if (/chatgpt/i.test(text)) tools.push("ChatGPT");
  return tools;
}

export function snapshotForStoredData(
  stored: { pullRequests: CodeAnalysisPullRequest[]; commits: CodeAnalysisCommit[] },
  filters: Partial<CodeAnalysisFilters>,
): CodeAnalysisSnapshot {
  const range = filters.range ?? "30d";
  const allRepos = [
    ...new Set([
      ...stored.pullRequests.map((p) => p.repo),
      ...stored.commits.map((c) => c.repo),
    ]),
  ];
  const selectedRepos =
    filters.repos && filters.repos.length > 0 ? filters.repos : allRepos;

  let prs = stored.pullRequests.filter((p) => selectedRepos.includes(p.repo));
  let commits = stored.commits.filter((c) => selectedRepos.includes(c.repo));

  if (filters.author) {
    prs = prs.filter((p) => p.author === filters.author);
    commits = commits.filter((c) => c.author === filters.author);
  }

  if (filters.branch && filters.branch !== "all") {
    commits = commits.filter((c) => !c.branch || c.branch === filters.branch);
  }

  const prsInRange = filterByTimeRange(prs, range, "mergedAt");
  const commitsInRange = filterByTimeRange(commits, range, "committedAt");
  const priorPrs = filterPriorPeriod(prs, range, "mergedAt");
  const priorCommits = filterPriorPeriod(commits, range, "committedAt");

  return computeCodeAnalysisSnapshot({
    prs: prsInRange,
    commits: commitsInRange,
    range,
    repos: selectedRepos,
    priorPrs,
    priorCommits,
  });
}
