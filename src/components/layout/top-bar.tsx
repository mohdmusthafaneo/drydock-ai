"use client";

import { formatSprintShortRange } from "@/lib/format-date";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OverviewLink } from "@/components/overview/overview-link";
import { ROLE_LABELS } from "@/lib/roles";
import type { SessionPayload } from "@/lib/session";
import { getSectionTabs, isNavItemActive } from "@/lib/workspace-mode";
import { cn } from "@/lib/utils";

export type TopBarSprint = {
  id: string;
  label: string;
  start: string;
  end: string;
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

function sprintName(sprint: TopBarSprint): string {
  const pipe = sprint.label.indexOf("|");
  if (pipe >= 0) return sprint.label.slice(0, pipe).trim();
  return sprint.label;
}

function SectionTabs({ email }: { email?: string | null }) {
  const pathname = usePathname();
  const tabs = getSectionTabs(email);

  return (
    <nav
      className="flex min-w-0 flex-1 items-stretch gap-[29px] overflow-x-auto"
      aria-label="Sections"
    >
      {tabs.map((tab) => {
        const active = isNavItemActive(pathname, tab.href);
        return (
          <OverviewLink
            key={tab.href}
            href={tab.href}
            className={cn(
              "relative flex shrink-0 items-center text-[14px] whitespace-nowrap transition-colors",
              active
                ? "font-semibold text-brown-text"
                : "text-[#65728a] hover:text-secondary",
            )}
          >
            {tab.label}
            {active ? (
              <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-[3px] bg-brown-underline" />
            ) : null}
          </OverviewLink>
        );
      })}
    </nav>
  );
}

function SprintChip({
  name,
  range,
  showChevron,
}: {
  name: string;
  range: string;
  showChevron?: boolean;
}) {
  return (
    <>
      <strong className="text-[13px] font-semibold text-[#4a2b1e]">{name}</strong>
      <span className="border-l border-border pl-[13px] text-[#7b8798]">
        {range}
      </span>
      {showChevron ? (
        <ChevronDown
          className="ml-auto h-[15px] w-[15px] shrink-0 text-muted"
          strokeWidth={1.7}
        />
      ) : null}
    </>
  );
}

function DateRangeButton({
  dateRangeLabel,
  sprints = [],
  defaultSprintId,
}: {
  dateRangeLabel: string;
  sprints?: TopBarSprint[];
  defaultSprintId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("sprint");
  const selected =
    sprints.find((s) => s.id === selectedId) ??
    (defaultSprintId
      ? sprints.find((s) => s.id === defaultSprintId)
      : undefined) ??
    sprints[0] ??
    null;
  const orderedSprints = [...sprints].sort((a, b) => {
    const byStart = b.start.localeCompare(a.start);
    return byStart !== 0 ? byStart : b.end.localeCompare(a.end);
  });

  const chipName = selected ? sprintName(selected) : dateRangeLabel;
  const chipRange = selected
    ? formatSprintShortRange(selected.start, selected.end)
    : null;

  function selectSprint(id: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("sprint", id);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-[42px] min-w-[245px] items-center gap-[13px] rounded-[9px] border border-border bg-pure-white px-[13px] text-[12px] text-[#334155] hover:bg-hover"
          aria-label="Select sprint"
        >
          {chipRange ? (
            <SprintChip name={chipName} range={chipRange} showChevron />
          ) : (
            <>
              <span className="truncate text-[13px] font-semibold text-[#4a2b1e]">
                {chipName}
              </span>
              <ChevronDown
                className="ml-auto h-[15px] w-[15px] shrink-0 text-muted"
                strokeWidth={1.7}
              />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Sprint window</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {orderedSprints.length === 0 ? (
          <DropdownMenuItem disabled>{dateRangeLabel}</DropdownMenuItem>
        ) : (
          orderedSprints.map((sprint) => (
            <DropdownMenuItem key={sprint.id} onSelect={() => selectSprint(sprint.id)}>
              <div className="min-w-0">
                <p className="truncate text-sm text-primary">{sprintName(sprint)}</p>
                <p className="truncate text-xs text-muted">
                  {formatSprintShortRange(sprint.start, sprint.end)}
                </p>
              </div>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ session }: { session: SessionPayload }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-hover"
        >
          <Avatar className="size-[38px]">
            <AvatarFallback className="bg-[#e9edf1] text-[12px] font-bold text-[#182230]">
              {initials(session.name)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden min-w-0 text-left lg:block">
            <span className="block truncate text-[12px] font-semibold text-ink">
              {session.name}
            </span>
            <span className="mt-0.5 block truncate text-[11px] text-muted">
              {ROLE_LABELS[session.role]}
            </span>
          </span>
          <ChevronDown className="hidden h-3.5 w-3.5 text-[#475467] lg:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium text-ink">{session.name}</p>
          <p className="truncate text-xs text-muted">{ROLE_LABELS[session.role]}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings" className="flex items-center gap-2">
            <Settings className="h-4 w-4" strokeWidth={1.5} />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* Radix MenuItem preventDefault on pointerdown blocks nested form submits */}
        <DropdownMenuItem
          onSelect={() => {
            const form = document.createElement("form");
            form.method = "POST";
            form.action = "/api/auth/logout";
            document.body.appendChild(form);
            form.submit();
          }}
        >
          <LogOut className="h-4 w-4" strokeWidth={1.5} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopBar({
  session,
  dateRangeLabel,
  sprints,
  defaultSprintId,
}: {
  session: SessionPayload;
  dateRangeLabel: string;
  sprints?: TopBarSprint[];
  defaultSprintId?: string;
}) {
  return (
    <header
      data-slot="top-bar"
      className="z-10 flex h-[54px] shrink-0 items-stretch justify-between border-b border-border-soft bg-[rgba(255,255,255,0.8)] pr-6 pl-[34px]"
    >
      <SectionTabs email={session.email} />
      <div className="flex shrink-0 items-center gap-[11px]">
        <DateRangeButton
          dateRangeLabel={dateRangeLabel}
          sprints={sprints}
          defaultSprintId={defaultSprintId}
        />
        <UserMenu session={session} />
      </div>
    </header>
  );
}
