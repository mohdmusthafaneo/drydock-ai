#!/usr/bin/env node
/**
 * Generates:
 *   1. src/lib/store/mock/connexus-overview-derived.ts
 *   2. src/lib/store/mock/connexus-lifecycle-data.ts
 * directly from output.json (90-day Connexus Jira dump).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUTPUT_JSON = path.join(ROOT, "output.json");
const OUT_OVERVIEW_TS = path.join(ROOT, "src/lib/store/mock/connexus-overview-derived.ts");
const OUT_LIFECYCLE_TS = path.join(ROOT, "src/lib/store/mock/connexus-lifecycle-data.ts");

const raw = JSON.parse(fs.readFileSync(OUTPUT_JSON, "utf8"));
const { meta, issues } = raw;

const AS_OF = new Date(meta.pulledAt);
const AS_OF_ISO = meta.pulledAt;
const SITE_URL = meta.siteUrl;
const PROJECT_KEY = "CX";
const ORG_NAME = "Connexus";
const TEAM_KEY = "CONNEXUS";
const TEAM_NAME = "Connexus";

// Extract the 4 most recent sprints from output.json (Sprint 40, 39, 38, 37)
const TARGET_SPRINT_NAMES = ["Sprint 40", "Sprint 39", "Sprint 38", "Sprint 37"];
const sprintMetaMap = new Map();
for (const issue of issues) {
  for (const s of issue.sprint || []) {
    if (TARGET_SPRINT_NAMES.includes(s.name) && !sprintMetaMap.has(s.name)) {
      sprintMetaMap.set(s.name, s);
    }
  }
}

const fmtShort = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

const SPRINTS = TARGET_SPRINT_NAMES.map((name) => {
  const s = sprintMetaMap.get(name);
  const id = name.replace(/\D+/g, "");
  const start = (s.startDate || "").slice(0, 10);
  const end = (s.endDate || "").slice(0, 10);
  const startLabel = fmtShort(start);
  const endLabel = fmtShort(end);
  const year = end.slice(0, 4);
  return {
    id,
    jiraSprintId: s.id,
    name,
    state: s.state,
    startLabel,
    endLabel,
    rangeLabel: `${startLabel} – ${endLabel}, ${year}`,
    start,
    end,
  };
});

const DEFAULT_SPRINT_ID = SPRINTS[0].id; // "40"
const PREV_MAP = { "40": "39", "39": "38", "38": "37", "37": null };

const isDone = (i) => i.lifecycle === "completed" || i.status?.categoryKey === "done";
const isTodo = (i) => i.lifecycle === "not_started" || i.status?.categoryKey === "new";
const isBlocked = (i) => /\b(blocked|onhold|on hold)\b/i.test(i.status?.name || "");
const isBug = (i) => (i.issuetype?.name || "").toLowerCase() === "bug";

function issuesInSprint(sprintName) {
  return issues.filter((i) => (i.sprint || []).some((s) => s.name === sprintName));
}

function buildBurndown(sprint, sprintIssues) {
  const total = sprintIssues.length;
  const startMs = Date.parse(sprint.start);
  const endMs = Date.parse(sprint.end);
  const days = Math.max(1, Math.round((endMs - startMs) / 864e5));
  const ideal = [];
  const actual = [];
  const step = Math.max(1, Math.floor(days / 7));

  for (let d = 0; d <= days; d += step) {
    const dt = new Date(startMs + d * 864e5);
    const label = fmtShort(dt.toISOString());
    ideal.push({ label, value: Math.max(0, Math.round(total * (1 - d / days))) });
    const doneByDay = sprintIssues.filter(
      (i) => isDone(i) && i.resolutiondate && Date.parse(i.resolutiondate) <= dt.getTime(),
    ).length;
    actual.push({ label, value: Math.max(0, total - doneByDay) });
  }
  return {
    completed: sprintIssues.filter(isDone).length,
    total,
    ideal,
    actual,
  };
}

function buildHeatmap(sprint, sprintIssues) {
  const startMs = Date.parse(sprint.start);
  const days = [];
  for (let d = 0; d < 11; d++) {
    const dt = new Date(startMs + d * 864e5);
    days.push(dt.toISOString().slice(0, 10));
  }
  const jiraCounts = days.map((dayStr) => {
    return sprintIssues.filter(
      (i) =>
        (i.created && i.created.slice(0, 10) === dayStr) ||
        (i.updated && i.updated.slice(0, 10) === dayStr) ||
        (i.resolutiondate && i.resolutiondate.slice(0, 10) === dayStr),
    ).length;
  });
  const maxJira = Math.max(1, ...jiraCounts);
  const toLevel = (c) => (c === 0 ? 0 : Math.min(4, Math.ceil((c / maxJira) * 4)));

  return {
    rangeLabel: "Last 2 weeks",
    dayLabels: days.map((d) => fmtShort(d)),
    rows: [
      { label: "Commits", cells: [1, 2, 3, 2, 2, 0, 0, 2, 3, 2, 3] },
      { label: "PRs", cells: [1, 1, 2, 2, 1, 0, 0, 1, 2, 2, 2] },
      { label: "Jira updates", cells: jiraCounts.map(toLevel) },
      { label: "Deployments", cells: [0, 1, 0, 1, 1, 0, 0, 0, 1, 0, 1] },
    ],
  };
}

function computeSprintMetrics(sprint) {
  const spIssues = issuesInSprint(sprint.name);
  const total = spIssues.length;
  const done = spIssues.filter(isDone).length;
  const open = spIssues.filter((i) => !isDone(i));
  const todo = open.filter(isTodo).length;
  const inProgress = open.length - todo;
  const blocked = open.filter(isBlocked).length;
  const bugsOpen = issues.filter((i) => !isDone(i) && isBug(i)).length;
  const completion = total > 0 ? Math.round((done / total) * 100) : 0;

  // Spillover / schedule risk: open issues in sprint that are To Do, High priority, or carried over from >1 sprint
  const riskItems = open
    .filter((i) => isTodo(i) || i.priority?.name === "High" || (i.sprint || []).length > 1)
    .map((i) => {
      const reason =
        i.priority?.name === "High" && isTodo(i)
          ? "high_priority_not_started"
          : i.priority?.name === "High"
            ? "high_priority"
            : isTodo(i)
              ? "not_started"
              : "carryover";
      return {
        key: i.key,
        summary: i.summary,
        teamKey: TEAM_KEY,
        teamName: TEAM_NAME,
        priority: i.priority?.name || "Medium",
        status: i.status?.name || "To Do",
        reason,
      };
    });

  const spillover = riskItems.length;
  const score = Math.max(20, Math.min(98, Math.round(completion * 0.75 + Math.max(0, 25 - blocked * 3 - Math.min(15, Math.round(spillover / 5))))));
  const band = score >= 75 ? "Healthy" : score >= 50 ? "Caution" : "At Risk";

  const resolvedLast7d = spIssues.filter(
    (i) => i.resolutiondate && AS_OF.getTime() - Date.parse(i.resolutiondate) <= 7 * 864e5,
  ).length;
  const staleOpen = open.filter(
    (i) => AS_OF.getTime() - Date.parse(i.created) > 30 * 864e5,
  ).length;
  const missingEstimates = open.filter((i) => i.storyPoints == null).length;
  const unassigned = open.filter((i) => !i.assignee).length;

  return {
    sprint,
    total,
    done,
    openCount: open.length,
    todo,
    inProgress,
    blocked,
    bugsOpen,
    completion,
    spillover,
    riskItems,
    score,
    band,
    resolvedLast7d,
    staleOpen,
    missingEstimates,
    unassigned,
    burndown: buildBurndown(sprint, spIssues),
    heatmap: buildHeatmap(sprint, spIssues),
  };
}

const metricsBySprintId = Object.fromEntries(SPRINTS.map((s) => [s.id, computeSprintMetrics(s)]));

const deliveryTrend = {
  rangeLabel: "Last 4 sprints",
  target: 75,
  points: [...SPRINTS].reverse().map((s) => ({
    label: s.name,
    value: metricsBySprintId[s.id].score,
  })),
};

function buildKpiPack(m) {
  const prevId = PREV_MAP[m.sprint.id];
  const prev = prevId ? metricsBySprintId[prevId] : null;
  const completionDelta = prev ? m.completion - prev.completion : 0;
  const blockedDelta = prev ? m.blocked - prev.blocked : 0;

  return {
    score: m.score,
    band: m.band,
    caption:
      m.band === "Healthy"
        ? `${m.sprint.name} is on track`
        : `${m.sprint.name} has ${m.spillover} spillover risk item${m.spillover === 1 ? "" : "s"}`,
    completion: m.completion,
    done: m.done,
    total: m.total,
    blocked: m.blocked,
    spillover: m.spillover,
    ai: 5,
    comp: 2,
    bugs: m.bugsOpen,
    takeaways: [
      {
        id: "blocked",
        title: `${m.blocked} item${m.blocked === 1 ? "" : "s"} blocked`,
        subtitle: blockedDelta === 0 ? "Flat vs last sprint" : `${blockedDelta > 0 ? "+" : ""}${blockedDelta} vs last sprint`,
        href: "/delivery-analysis?riskFocus=blockers",
        tone: m.blocked > 0 ? "warning" : "success",
        glyph: "↗",
      },
      {
        id: "at-risk",
        title: `${m.spillover} item${m.spillover === 1 ? "" : "s"} at risk`,
        subtitle: "Carryover or still To Do",
        href: "/delivery-analysis?riskFocus=schedule#schedule-risk",
        tone: m.spillover > 10 ? "warning" : "success",
        glyph: "◷",
      },
      {
        id: "ai",
        title: "AI code risk at 5%",
        subtitle: "No high-risk areas",
        href: "/code-analysis",
        tone: "success",
        glyph: "</>",
      },
      {
        id: "compliance",
        title: "2 compliance findings",
        subtitle: "Mock — not in Jira export",
        href: "/governance",
        tone: "success",
        glyph: "♢",
      },
    ],
    pillars: [
      {
        id: "delivery",
        name: "Delivery",
        score: m.completion,
        delta: completionDelta,
        footnote: `${m.done} / ${m.total} completed`,
        progress: m.completion,
        tone: m.completion >= 70 ? "good" : "steady",
        glyph: "⚑",
        href: "/delivery-analysis",
      },
      {
        id: "code",
        name: "Code",
        score: 85,
        delta: 2,
        footnote: "5% AI risk · mock",
        progress: 85,
        tone: "good",
        glyph: "</>",
        href: "/code-analysis",
      },
      {
        id: "qa",
        name: "QA",
        score: Math.max(40, 100 - Math.min(50, Math.round(m.bugsOpen / 2))),
        delta: 0,
        footnote: `${m.bugsOpen} open bugs in CX`,
        progress: Math.max(40, 100 - Math.min(50, Math.round(m.bugsOpen / 2))),
        tone: m.bugsOpen > 40 ? "warn" : "good",
        glyph: "✓",
        href: "/qa",
      },
      {
        id: "compliance",
        name: "Compliance",
        score: 88,
        delta: 0,
        footnote: "2 open · mock",
        progress: 88,
        tone: "good",
        glyph: "♢",
        href: "/governance",
      },
    ],
    attention_count: (m.blocked > 0 ? 1 : 0) + (m.spillover > 0 ? 1 : 0),
    attention_message:
      m.spillover > 0
        ? `${m.sprint.name} has ${m.spillover} open carryover/To Do items and ${m.blocked} on-hold items.`
        : `${m.sprint.name} delivery signals look manageable — keep owners current.`,
  };
}

function buildDeliveryPack(m) {
  return {
    overdue: 0,
    resolvedLast7d: m.resolvedLast7d,
    statusBreakdown: {
      todo: m.todo,
      inProgress: m.inProgress,
      done: m.done,
    },
    openIssues: m.openCount,
    missingDueDateInProgress: m.inProgress,
    staleOpen: m.staleOpen,
    missingEstimates: m.missingEstimates,
    unassigned: m.unassigned,
    versions: SPRINTS.map((s) => ({
      id: `sprint-${s.id}`,
      name: s.name,
      released: s.state === "closed",
      releaseDate: s.end,
      overdue: s.state === "active" && Date.parse(s.end) < AS_OF.getTime(),
      openIssuesInVersion: metricsBySprintId[s.id].openCount,
    })),
  };
}

function buildScheduleRiskPack(m) {
  return {
    definition: "Open sprint work that is High priority, still To Do, or carried over across multiple sprints.",
    total: m.riskItems.length,
    byTeam:
      m.riskItems.length > 0
        ? [{ key: TEAM_KEY, name: TEAM_NAME, count: m.riskItems.length }]
        : [],
    items: m.riskItems.slice(0, 40),
  };
}

const defaultMetrics = metricsBySprintId[DEFAULT_SPRINT_ID];
const defaultKpis = buildKpiPack(defaultMetrics);

const bySprint = {};
const byTeamSprint = {};
const scheduleRiskBySprint = {};
const scheduleRiskByTeamSprint = {};
const deliveryBySprint = {};
const deliveryByTeamSprint = {};

for (const s of SPRINTS) {
  const m = metricsBySprintId[s.id];
  const charts = {
    deliveryTrend,
    burndown: m.burndown,
    heatmap: m.heatmap,
  };
  if (s.id !== DEFAULT_SPRINT_ID) {
    const kpis = buildKpiPack(m);
    bySprint[s.id] = { kpis, charts };
    byTeamSprint[`${TEAM_KEY}:${s.id}`] = kpis;
  }
  scheduleRiskBySprint[s.id] = buildScheduleRiskPack(m);
  scheduleRiskByTeamSprint[`${TEAM_KEY}:${s.id}`] = buildScheduleRiskPack(m);
  deliveryBySprint[s.id] = buildDeliveryPack(m);
  deliveryByTeamSprint[`${TEAM_KEY}:${s.id}`] = buildDeliveryPack(m);
}

const overviewDerived = {
  lastSyncAt: AS_OF_ISO,
  orgName: ORG_NAME,
  projectKey: PROJECT_KEY,
  defaultSprintId: DEFAULT_SPRINT_ID,
  teams: [{ key: TEAM_KEY, name: TEAM_NAME }],
  sprints: SPRINTS.map(({ id, name, startLabel, endLabel, rangeLabel, start, end }) => ({
    id,
    name,
    startLabel,
    endLabel,
    rangeLabel,
    start,
    end,
  })),
  base: {
    ...defaultKpis,
    charts: {
      deliveryTrend,
      burndown: defaultMetrics.burndown,
      heatmap: defaultMetrics.heatmap,
    },
  },
  byTeam: {
    [TEAM_KEY]: {
      ...defaultKpis,
      charts: {
        deliveryTrend,
        burndown: defaultMetrics.burndown,
        heatmap: defaultMetrics.heatmap,
      },
    },
  },
  bySprint,
  byTeamSprint,
  scheduleRiskBySprint,
  scheduleRiskByTeamSprint,
  jiraSiteUrl: SITE_URL,
  deliveryBySprint,
  deliveryByTeamSprint,
};

fs.writeFileSync(
  OUT_OVERVIEW_TS,
  `/**
 * Overview & Delivery mock derived directly from Connexus 90-day Jira dump (\`output.json\`).
 * Generated by \`scripts/generate-connexus-from-output-json.mjs\`.
 *
 * Jira-backed: Connexus project CX, Sprints 37–40 (${issues.length} issues, pulled ${AS_OF_ISO}).
 * Non-Jira rows (AI code risk, compliance, commits/PRs/deployments) remain mocked.
 */
export const CONNEXUS_OVERVIEW_DERIVED = ${JSON.stringify(overviewDerived, null, 2)} as const;
`,
);

// 2. Generate real Connexus lifecycle issues from output.json
const lifecycleIssues = issues.map((i) => {
  const transitions = [];
  for (const h of i.changelog?.histories || []) {
    for (const item of h.items || []) {
      if (item.field === "status") {
        transitions.push({
          from: item.fromString || undefined,
          to: item.toString,
          at: h.created,
        });
      }
    }
  }
  transitions.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  return {
    key: i.key,
    summary: i.summary,
    issueType: i.issuetype?.name || "Task",
    status: i.status?.name || "To Do",
    priority: i.priority?.name || "Medium",
    assignee: i.assignee?.displayName || undefined,
    created: i.created,
    resolutionDate: i.resolutiondate || undefined,
    storyPoints: i.storyPoints ?? undefined,
    transitions,
  };
});

fs.writeFileSync(
  OUT_LIFECYCLE_TS,
  `import type { LifecycleTransition } from "@/lib/delivery-analysis/lifecycle-types";

/**
 * Real Connexus (CX) Jira issues & status transitions extracted from \`output.json\`.
 * Generated by \`scripts/generate-connexus-from-output-json.mjs\`.
 */
export type ConnexusRawLifecycleIssue = {
  key: string;
  summary: string;
  issueType: string;
  status: string;
  priority: string;
  assignee?: string;
  created: string;
  resolutionDate?: string;
  storyPoints?: number;
  transitions: LifecycleTransition[];
};

export const CONNEXUS_LIFECYCLE_PULLED_AT = ${JSON.stringify(AS_OF_ISO)};
export const CONNEXUS_LIFECYCLE_SITE_URL = ${JSON.stringify(SITE_URL)};
export const CONNEXUS_LIFECYCLE_ISSUES: ConnexusRawLifecycleIssue[] = ${JSON.stringify(lifecycleIssues)};
`,
);

console.log("Generated:", OUT_OVERVIEW_TS);
console.log("Generated:", OUT_LIFECYCLE_TS, `(${lifecycleIssues.length} issues)`);
