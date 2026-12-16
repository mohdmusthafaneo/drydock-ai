import type { OverviewDashboardModel } from "@/lib/overview/types";
import { buildMockScoreDerivation } from "@/lib/overview/score-derivation";
import { METRIC_HREFS, PILLAR_HREFS } from "@/lib/overview/nav-context";
import { type Dimensioned } from "@/lib/store/dimensions";
import type { DeepPartial } from "@/lib/store/deep";
import { TPT_OVERVIEW_DERIVED } from "@/lib/store/mock/tpt-overview-derived";
import type { OverviewDerivedPack } from "@/lib/store/mock/overview-derived";

export const OVERVIEW_LAST_SYNC_AT = TPT_OVERVIEW_DERIVED.lastSyncAt;

type OverviewLeaf = {
  deliveryConfidence: OverviewDashboardModel["deliveryConfidence"];
  keyTakeaways: OverviewDashboardModel["keyTakeaways"];
  pillars: OverviewDashboardModel["pillars"];
  deliveryTrend: OverviewDashboardModel["deliveryTrend"];
  burndown: OverviewDashboardModel["burndown"];
  heatmap: OverviewDashboardModel["heatmap"];
  attention: OverviewDashboardModel["attention"];
  leadership: OverviewDashboardModel["leadership"];
  empty: boolean;
};

/** Leadership approvals are not in the Jira export — default mock for TPT only. */
const MOCK_LEADERSHIP = { count: 1, href: "/approvals" } as const;
const EMPTY_LEADERSHIP = { count: 0, href: "/dashboard" } as const;

function mutableClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

type DerivedKpis = {
  score: number;
  band: OverviewDashboardModel["deliveryConfidence"]["band"];
  caption: string;
  completion: number;
  done: number;
  total: number;
  blocked: number;
  spillover: number;
  ai: number;
  takeaways: OverviewDashboardModel["keyTakeaways"];
  pillars: OverviewDashboardModel["pillars"];
  attention_count: number;
  attention_message: string;
};

type DerivedCharts = {
  deliveryTrend: OverviewLeaf["deliveryTrend"];
  burndown: OverviewLeaf["burndown"];
  heatmap: OverviewLeaf["heatmap"];
};

function asKpis(raw: unknown): DerivedKpis {
  return mutableClone(raw) as DerivedKpis;
}

function asCharts(raw: unknown): DerivedCharts {
  return mutableClone(raw) as DerivedCharts;
}

function leafFromDerived(kpis: DerivedKpis, charts: DerivedCharts): OverviewLeaf {
  const pillars = kpis.pillars.map((p) => ({
    ...p,
    href: p.href ?? PILLAR_HREFS[p.id],
  }));

  return {
    deliveryConfidence: {
      score: kpis.score,
      band: kpis.band,
      caption: kpis.caption,
      href: "/delivery-analysis",
      metrics: [
        {
          id: "completion",
          label: "Sprint completion",
          value: `${kpis.completion}%`,
          progress: kpis.completion,
          annotation: `${kpis.done} / ${kpis.total}`,
          icon: "flag",
          href: METRIC_HREFS.completion,
        },
        {
          id: "blocked",
          label: "Items blocked",
          value: kpis.blocked,
          progress: Math.min(100, kpis.blocked),
          icon: "circle-x",
          href: METRIC_HREFS.blocked,
        },
        {
          id: "spillover",
          label: "Items at risk",
          value: kpis.spillover,
          progress: Math.min(100, kpis.spillover),
          icon: "trend-up",
          href: METRIC_HREFS.spillover,
        },
        {
          id: "ai-risk",
          label: "AI code risk",
          value: `${kpis.ai}%`,
          progress: kpis.ai,
          icon: "x",
          href: METRIC_HREFS["ai-risk"],
        },
      ],
      derivation: buildMockScoreDerivation({
        score: kpis.score,
        band: kpis.band,
        completion: kpis.completion,
        done: kpis.done,
        total: kpis.total,
        blocked: kpis.blocked,
        spillover: kpis.spillover,
        pillars,
      }),
    },
    keyTakeaways: kpis.takeaways,
    pillars,
    deliveryTrend: charts.deliveryTrend,
    burndown: charts.burndown,
    heatmap: charts.heatmap,
    attention:
      kpis.attention_count > 0
        ? {
            count: kpis.attention_count,
            message: kpis.attention_message,
            href: "/delivery-analysis?riskFocus=schedule#schedule-risk",
          }
        : null,
    leadership: { ...MOCK_LEADERSHIP },
    empty: false,
  };
}

/** Clear leadership mock when the org has no approvals evidence. */
export function withEmptyLeadership(leaf: OverviewLeaf): OverviewLeaf {
  return { ...leaf, leadership: { ...EMPTY_LEADERSHIP } };
}

function teamPatch(
  kpis: DerivedKpis,
  baseCharts: DerivedCharts,
): DeepPartial<OverviewLeaf> {
  const leaf = leafFromDerived(kpis, baseCharts);
  return {
    deliveryConfidence: leaf.deliveryConfidence,
    keyTakeaways: leaf.keyTakeaways,
    pillars: leaf.pillars,
    attention: leaf.attention,
  };
}

function sprintOrgPatch(
  kpis: DerivedKpis,
  charts: DerivedCharts,
): DeepPartial<OverviewLeaf> {
  const leaf = leafFromDerived(kpis, charts);
  return {
    deliveryConfidence: leaf.deliveryConfidence,
    keyTakeaways: leaf.keyTakeaways,
    pillars: leaf.pillars,
    attention: leaf.attention,
    leadership: leaf.leadership,
    deliveryTrend: leaf.deliveryTrend,
    burndown: leaf.burndown,
    heatmap: leaf.heatmap,
  };
}

/**
 * Overview fixture from a Jira-derived pack (`tpt` / `connexus-overview-derived.ts`).
 * AI risk, compliance, git/deploy heatmap rows, and leadership stay mocked.
 */
export function buildMockOverviewFromDerived(
  derived: OverviewDerivedPack,
): Dimensioned<OverviewLeaf> {
  const baseCharts = asCharts(derived.base.charts);

  const byTeam: Dimensioned<OverviewLeaf>["byTeam"] = {};
  for (const [key, kpis] of Object.entries(derived.byTeam)) {
    byTeam[key] = teamPatch(asKpis(kpis), baseCharts);
  }

  const bySprint: Dimensioned<OverviewLeaf>["bySprint"] = {};
  for (const [id, entry] of Object.entries(derived.bySprint)) {
    bySprint[id] = sprintOrgPatch(asKpis(entry.kpis), asCharts(entry.charts));
  }

  const byTeamSprint: Dimensioned<OverviewLeaf>["byTeamSprint"] = {};
  for (const [key, kpis] of Object.entries(derived.byTeamSprint)) {
    byTeamSprint[key] = teamPatch(asKpis(kpis), baseCharts);
  }

  return {
    base: leafFromDerived(asKpis(derived.base), baseCharts),
    byTeam,
    bySprint,
    byTeamSprint,
  };
}

export function buildMockOverview(): Dimensioned<OverviewLeaf> {
  return buildMockOverviewFromDerived(
    TPT_OVERVIEW_DERIVED as unknown as OverviewDerivedPack,
  );
}

/** @deprecated Prefer buildMockOverview; kept for gradual migration. */
export const mockOverviewDimensioned = buildMockOverview();
