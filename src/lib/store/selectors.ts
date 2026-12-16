import { resolve, pick } from "@/lib/store/dimensions";
import { isNavFeatureEnabled, isNavPathEnabled } from "@/lib/feature-flags";
import { buildMockScoreDerivation } from "@/lib/overview/score-derivation";
import type {
  AppStoreState,
  OverviewDashboardModel,
  OverviewSprintOption,
} from "@/lib/store/types";
import type { CursorAiSnapshot } from "@/lib/cursor-api/types";
import type { DeliveryAnalysisSnapshot } from "@/lib/delivery-analysis/types";
import type { ProductivitySnapshot } from "@/lib/productivity/types";
import { buildCursorAiSnapshotFromProductivity } from "@/lib/store/mock/ai-snapshot";

function defaultSprintId(state: AppStoreState): string {
  const { dimensions } = state.data;
  return (
    dimensions.sprints.find((s) => s.id === dimensions.defaultSprintId)?.id ??
    dimensions.sprints[0]?.id ??
    dimensions.defaultSprintId
  );
}

export function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function sprintChipLabel(sprint: OverviewSprintOption): string {
  return `${sprint.name} | ${sprint.startLabel} – ${sprint.endLabel}`;
}

/**
 * Resolve filter-aware Overview leaf into a full OverviewDashboardModel
 * with shell fields (greeting, sprint picker, teams, lastSyncAt).
 */
function overviewPathEnabled(href: string, email?: string | null): boolean {
  const path = href.split(/[?#]/)[0] || href;
  return isNavPathEnabled(path, email);
}

function filterOverviewForViewer<T extends { id: string; href?: string }>(
  items: T[],
  email?: string | null,
): T[] {
  return items.filter((item) => {
    if (item.id === "compliance") {
      return isNavFeatureEnabled("nav.governance", email);
    }
    if (item.id === "qa") {
      return isNavFeatureEnabled("nav.qa", email);
    }
    if (item.href) {
      return overviewPathEnabled(item.href, email);
    }
    return true;
  });
}

export function selectOverviewModel(state: AppStoreState): OverviewDashboardModel {
  const { data, filters } = state;
  const email = data.user.email;
  const sprintId = filters.sprint ?? defaultSprintId(state);
  const leaf = resolve(data.overview, {
    team: filters.team,
    sprint: sprintId,
  });

  const sprint =
    data.dimensions.sprints.find((s) => s.id === sprintId) ??
    data.dimensions.sprints.find((s) => s.id === data.dimensions.defaultSprintId) ??
    data.dimensions.sprints[0]!;

  const caption = leaf.deliveryConfidence.caption.replace(
    /Sprint \d+/g,
    sprint.name,
  );

  const pillars = filterOverviewForViewer(leaf.pillars, email);
  const keyTakeaways = filterOverviewForViewer(leaf.keyTakeaways, email);

  const completionMetric = leaf.deliveryConfidence.metrics.find(
    (m) => m.id === "completion",
  );
  const blockedMetric = leaf.deliveryConfidence.metrics.find(
    (m) => m.id === "blocked",
  );
  const spilloverMetric = leaf.deliveryConfidence.metrics.find(
    (m) => m.id === "spillover",
  );
  const [doneRaw, totalRaw] = String(completionMetric?.annotation ?? "0 / 0")
    .split("/")
    .map((part) => Number(part.trim()));
  const derivation = buildMockScoreDerivation({
    score: leaf.deliveryConfidence.score,
    band: leaf.deliveryConfidence.band,
    completion: completionMetric?.progress ?? 0,
    done: Number.isFinite(doneRaw) ? doneRaw : 0,
    total: Number.isFinite(totalRaw) ? totalRaw : 0,
    blocked: Number(blockedMetric?.value ?? 0),
    spillover: Number(spilloverMetric?.value ?? 0),
    pillars,
  });

  return {
    greetingName: data.user.greetingName,
    greeting: greetingForHour(new Date().getHours()),
    sprint: {
      id: sprint.id,
      name: sprint.name,
      startLabel: sprint.startLabel,
      endLabel: sprint.endLabel,
      rangeLabel: sprint.rangeLabel,
    },
    sprints: data.dimensions.sprints,
    teamKey: filters.team,
    teams: data.dimensions.teams,
    deliveryConfidence: {
      ...leaf.deliveryConfidence,
      caption,
      derivation,
    },
    keyTakeaways,
    pillars,
    deliveryTrend: leaf.deliveryTrend,
    burndown: leaf.burndown,
    heatmap: leaf.heatmap,
    attention: leaf.attention,
    leadership: leaf.leadership,
    lastSyncAt: data.meta.lastSyncAt,
    empty: leaf.empty,
  };
}

export type ShellChrome = {
  organizationName: string;
  projects: { key: string; name: string }[];
  lastSyncAt: string | null;
  sprints: Array<{ id: string; label: string; start: string; end: string }>;
  activeSprintLabel: string | undefined;
  defaultSprintId: string;
};

/** TopBar / Sidebar chrome derived from AppData + filters. */
export function selectShellChrome(state: AppStoreState): ShellChrome {
  const { data, filters } = state;
  const sprintId = filters.sprint ?? defaultSprintId(state);
  const active =
    data.dimensions.sprints.find((s) => s.id === sprintId) ??
    data.dimensions.sprints.find((s) => s.id === data.dimensions.defaultSprintId);

  return {
    organizationName: data.org.name,
    projects: data.dimensions.projects,
    lastSyncAt: data.meta.lastSyncAt,
    sprints: data.dimensions.sprints.map((s) => ({
      id: s.id,
      label: sprintChipLabel(s),
      start: s.start,
      end: s.end,
    })),
    activeSprintLabel: active ? sprintChipLabel(active) : undefined,
    defaultSprintId: data.dimensions.defaultSprintId,
  };
}

/** AI code risk % for the active team filter (org default when unfiltered). */
export function selectAiRiskPct(state: AppStoreState): number {
  const { data, filters } = state;
  const { aiRiskPctByTeam, defaultAiRiskPct } = data.codeAnalysis;
  if (filters.team && aiRiskPctByTeam[filters.team] != null) {
    return aiRiskPctByTeam[filters.team]!;
  }
  return defaultAiRiskPct;
}

/**
 * Delivery page snapshot for the selected sprint/team from the store.
 */
export function selectDeliveryAnalysisSnapshot(
  state: AppStoreState,
): DeliveryAnalysisSnapshot {
  const { data, filters } = state;
  const sprintId = filters.sprint ?? defaultSprintId(state);
  return pick(data.deliveryAnalysis, {
    team: filters.team,
    sprint: sprintId,
  });
}

/**
 * Productivity page snapshot for the selected sprint/team from the store.
 */
export function selectProductivitySnapshot(
  state: AppStoreState,
): ProductivitySnapshot {
  const { data, filters } = state;
  const sprintId = filters.sprint ?? defaultSprintId(state);
  return pick(data.productivity, {
    team: filters.team,
    sprint: sprintId,
  });
}

/**
 * AI tab snapshot — Cursor-shaped metrics derived from productivity PRs,
 * sprint window, and repos in AppData (same world as Overview).
 */
export function selectAiSnapshot(state: AppStoreState): CursorAiSnapshot {
  return buildCursorAiSnapshotFromProductivity({
    productivity: selectProductivitySnapshot(state),
    dimensions: state.data.dimensions,
    lastSyncAt: state.data.meta.lastSyncAt,
  });
}
