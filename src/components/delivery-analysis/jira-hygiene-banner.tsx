"use client";

import Link from "next/link";
import { ExecutiveVerdictBanner } from "@/components/executive-briefing/executive-verdict-banner";
import { JiraIssueLink } from "@/components/delivery-analysis/jira-issue-link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isNavFeatureEnabled } from "@/lib/feature-flags";
import type { DeliveryAnalysisSnapshot } from "@/lib/delivery-analysis/types";
import { cn } from "@/lib/utils";

type HygieneSnapshot = NonNullable<DeliveryAnalysisSnapshot["jiraHygiene"]>;
type HygieneFinding = HygieneSnapshot["findings"][number];

function severityClass(severity: HygieneFinding["severity"]): string {
  if (severity === "critical") return "border-destructive/30 bg-destructive/10 text-destructive";
  if (severity === "warning") return "border-warning/30 bg-warning/10 text-warning";
  return "border-border bg-elevated text-muted";
}

function summarizeReasons(findings: HygieneFinding[], projectKey?: string): string {
  if (findings.length === 0) {
    return "Scores shown with low confidence — Jira boards are not maintained per the agreed workflow. Treat delivery KPIs as directional until hygiene improves.";
  }
  const scope = projectKey ? `Project ${projectKey}` : "This board";
  const bullets = findings
    .slice(0, 3)
    .map((f) => f.value.replace(/\.$/, ""))
    .join("; ");
  const more =
    findings.length > 3 ? ` (+${findings.length - 3} more below)` : "";
  return `${scope} is below the maintenance threshold because: ${bullets}${more}. Delivery KPIs are directional until these board gaps are fixed.`;
}

function HygieneFindingsList({
  findings,
  project,
  score,
  showToolchainLink,
}: {
  findings: HygieneFinding[];
  project?: HygieneSnapshot["worstProject"];
  score: number;
  showToolchainLink: boolean;
}) {
  if (findings.length === 0) return null;

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-pure-white px-5 py-4 shadow-[var(--shadow)]">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-primary">
            Why {project ? `project ${project.key}` : "this board"} is below threshold
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Hygiene score {score}/100
            {project?.name ? ` · ${project.name}` : ""}. Each finding below is a concrete
            board-maintenance gap that reduces trust in delivery KPIs.
          </p>
        </div>
        {showToolchainLink ? (
          <Link
            href="/governance/toolchain-mapping"
            className="text-xs text-chart-blue hover:underline"
          >
            Review agreed workflow →
          </Link>
        ) : null}
      </div>
      <ul className="space-y-2">
        {findings.map((finding) => (
          <li
            key={`${finding.projectKey ?? ""}-${finding.id}-${finding.label}`}
            className="rounded-lg border border-border-subtle px-3 py-2.5 text-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex rounded-[8px] border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                  severityClass(finding.severity),
                )}
              >
                {finding.severity}
              </span>
              <p className="font-medium text-primary">
                {finding.projectKey ? `${finding.projectKey} · ` : ""}
                {finding.label}
              </p>
            </div>
            <p className="mt-1 text-secondary">{finding.value}</p>
            <p className="mt-1 text-xs text-muted">{finding.recommendation}</p>
            <JiraIssueLink href={finding.jiraUrl} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function JiraHygieneBanner({
  hygiene,
  viewerEmail,
}: {
  hygiene: HygieneSnapshot;
  viewerEmail?: string | null;
}) {
  if (!hygiene.degradesTrust) return null;

  const project = hygiene.worstProject;
  const headline = project
    ? `Project ${project.key} Jira maintenance is below threshold`
    : "Jira maintenance is below threshold";
  const findings = hygiene.findings;
  const showToolchainLink = isNavFeatureEnabled("nav.governance", viewerEmail);

  return (
    <div className="space-y-3">
      <ExecutiveVerdictBanner
        verdict="attention"
        verdictLabel="Low confidence"
        headline={headline}
        subcopy={summarizeReasons(findings, project?.key)}
      />
      <HygieneFindingsList
        findings={findings}
        project={project}
        score={hygiene.score}
        showToolchainLink={showToolchainLink}
      />
    </div>
  );
}

export function JiraHygieneFindingsCard({
  findings,
  viewerEmail,
}: {
  findings: HygieneSnapshot["findings"];
  viewerEmail?: string | null;
}) {
  // Banner already surfaces the same findings when trust is degraded — avoid duplicate lists.
  if (findings.length === 0) return null;
  const showToolchainLink = isNavFeatureEnabled("nav.governance", viewerEmail);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Jira hygiene findings</CardTitle>
        <CardDescription>
          Data-trust issues — distinct from delivery blockers.
          {showToolchainLink ? (
            <>
              {" "}
              <Link href="/governance/toolchain-mapping" className="text-chart-blue hover:underline">
                Review agreed workflow
              </Link>
            </>
          ) : null}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {findings.map((finding) => (
          <div
            key={`${finding.projectKey ?? ""}-${finding.id}-${finding.label}`}
            className="rounded-lg border border-border-subtle px-3 py-2 text-sm"
          >
            <p className="font-medium text-primary">
              {finding.projectKey ? `${finding.projectKey} · ` : ""}
              {finding.label}
            </p>
            <p className="text-secondary">{finding.value}</p>
            <p className="mt-1 text-xs text-muted">{finding.recommendation}</p>
            <JiraIssueLink href={finding.jiraUrl} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function gradeClass(grade: "good" | "fair" | "poor"): string {
  if (grade === "good") return "border-success/30 bg-success-muted text-success";
  if (grade === "fair") return "border-warning/30 bg-warning/10 text-warning";
  return "border-destructive/30 bg-destructive/10 text-destructive";
}

export function HygieneGradeChip({ grade }: { grade: "good" | "fair" | "poor" }) {
  const labels = { good: "Hygiene good", fair: "Hygiene fair", poor: "Hygiene poor" };
  return (
    <span
      className={`shrink-0 rounded-[8px] border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${gradeClass(grade)}`}
    >
      {labels[grade]}
    </span>
  );
}
