/**
 * Strip Connexus UI data that is not backed by GitHub, Jira (90d),
 * or PR/GitHub-derived AI attribution.
 */
import type { AppData, OverviewLeaf } from "@/lib/store/types";
import type { DeliveryAnalysisSnapshot } from "@/lib/delivery-analysis/types";
import type { ProductivitySnapshot } from "@/lib/productivity/types";
import type { Dimensioned } from "@/lib/store/dimensions";

const GITHUB_HEATMAP_LABELS = new Set(["Commits", "PRs", "Deployments"]);

function stripGithubHeatmapRows(leaf: OverviewLeaf, keepGithub: boolean): OverviewLeaf {
  if (keepGithub || !leaf.heatmap?.rows) return leaf;
  return {
    ...leaf,
    heatmap: {
      ...leaf.heatmap,
      rows: leaf.heatmap.rows.filter((row) => !GITHUB_HEATMAP_LABELS.has(row.label)),
    },
  };
}

function alignAiRisk(leaf: OverviewLeaf, aiPct: number): OverviewLeaf {
  const metrics = leaf.deliveryConfidence.metrics.map((m) =>
    m.id === "ai-risk"
      ? { ...m, value: `${aiPct}%`, progress: aiPct }
      : m,
  );
  const keyTakeaways = leaf.keyTakeaways.map((t) =>
    t.id === "ai"
      ? {
          ...t,
          title: `AI code risk at ${aiPct}%`,
          subtitle: "From merged-PR title/body markers",
          tone: aiPct >= 25 ? ("warning" as const) : ("success" as const),
        }
      : t,
  );
  const pillars = leaf.pillars.map((p) =>
    p.id === "code"
      ? {
          ...p,
          score: Math.max(40, 100 - aiPct),
          progress: Math.max(40, 100 - aiPct),
          footnote: `${aiPct}% AI risk · GitHub`,
        }
      : p,
  );
  return {
    ...leaf,
    deliveryConfidence: { ...leaf.deliveryConfidence, metrics },
    keyTakeaways,
    pillars,
  };
}

function sanitizeOverviewLeaf(
  leaf: OverviewLeaf,
  opts: { keepGithubHeatmap: boolean; aiPct: number },
): OverviewLeaf {
  let next = stripGithubHeatmapRows(leaf, opts.keepGithubHeatmap);
  next = alignAiRisk(next, opts.aiPct);
  return {
    ...next,
    // No approvals mock — leadership card should not invent decisions.
    leadership: { count: 0, href: "/dashboard" },
    attention: next.attention
      ? {
          ...next.attention,
          // Point at Delivery evidence, not the TPT attention queue.
          href: "/delivery-analysis?riskFocus=schedule#schedule-risk",
        }
      : null,
  };
}

function sanitizeDeliverySnapshot(
  snapshot: DeliveryAnalysisSnapshot,
): DeliveryAnalysisSnapshot {
  const findings = (snapshot.jiraHygiene?.findings ?? []).filter(
    (f) => f.id !== "missing-due-dates" && f.id !== "high-overdue",
  );
  const degradesTrust =
    findings.some((f) => f.severity === "critical") ||
    (snapshot.jiraHygiene?.score ?? 100) < 60;

  return {
    ...snapshot,
    // Sprint→fixVersion mapping is not real Jira fixVersions.
    versions: [],
    gaps: snapshot.gaps.filter(
      (g) =>
        !/lack an ETA/i.test(g.gap) &&
        !/no due date/i.test(g.gap) &&
        !/Fix version/i.test(g.gap),
    ),
    signals: snapshot.signals.filter((s) => s.id !== "version-slip"),
    jiraHygiene: snapshot.jiraHygiene
      ? {
          ...snapshot.jiraHygiene,
          findings,
          degradesTrust: findings.length > 0 ? degradesTrust : false,
          score:
            findings.length === 0
              ? Math.max(snapshot.jiraHygiene.score, 75)
              : snapshot.jiraHygiene.score,
        }
      : undefined,
  };
}

function sanitizeProductivitySnapshot(
  snapshot: ProductivitySnapshot,
): ProductivitySnapshot {
  return {
    ...snapshot,
    contributors: snapshot.contributors.map((c) => ({
      ...c,
      // SP was invented as "1 per CX key in PR title" — not Jira story points.
      storyPointsCompleted: 0,
      storyPointsSkipped: 0,
      ticketsSkipped: 0,
    })),
  };
}

function mapDimensioned<T>(
  data: Dimensioned<T>,
  map: (leaf: T, key: string | null) => T,
): Dimensioned<T> {
  // Overview/delivery cells are stored as full leaves in Connexus packs.
  const asLeaf = (value: unknown): T => value as T;
  return {
    base: map(data.base, null),
    byTeam: Object.fromEntries(
      Object.entries(data.byTeam ?? {}).map(([k, v]) => [k, map(asLeaf(v), k)]),
    ),
    bySprint: Object.fromEntries(
      Object.entries(data.bySprint ?? {}).map(([k, v]) => [k, map(asLeaf(v), k)]),
    ),
    byTeamSprint: Object.fromEntries(
      Object.entries(data.byTeamSprint ?? {}).map(([k, v]) => [
        k,
        map(asLeaf(v), k),
      ]),
    ),
  } as Dimensioned<T>;
}

export function sanitizeConnexusAppData(data: AppData): AppData {
  const defaultSprint = data.dimensions.defaultSprintId;
  const aiPct =
    data.codeAnalysis.snapshot?.kpis.aiLinesPct ??
    data.codeAnalysis.defaultAiRiskPct;

  const overview = mapDimensioned<OverviewLeaf>(data.overview, (leaf, key) => {
    // GitHub heatmap rows are only trusted for the default sprint (and team
    // patches that reuse base charts). Other sprints keep Jira updates only.
    const keepGithub =
      key == null ||
      key === defaultSprint ||
      Boolean(data.dimensions.teams.find((t) => t.key === key)) ||
      key.endsWith(`:${defaultSprint}`);
    return sanitizeOverviewLeaf(leaf, {
      keepGithubHeatmap: keepGithub,
      aiPct,
    });
  });

  const deliveryAnalysis = mapDimensioned<DeliveryAnalysisSnapshot>(
    data.deliveryAnalysis,
    (leaf) => sanitizeDeliverySnapshot(leaf),
  );

  const productivity = mapDimensioned<ProductivitySnapshot>(
    data.productivity,
    (leaf) => sanitizeProductivitySnapshot(leaf),
  );

  return {
    ...data,
    overview,
    deliveryAnalysis,
    productivity,
    codeAnalysis: {
      ...data.codeAnalysis,
      defaultAiRiskPct: aiPct,
      aiRiskPctByTeam: Object.fromEntries(
        Object.keys(data.codeAnalysis.aiRiskPctByTeam).map((k) => [k, aiPct]),
      ),
    },
  };
}
