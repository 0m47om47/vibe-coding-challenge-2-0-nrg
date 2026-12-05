"use client";

import Link from "next/link";
import { UsersThree } from "@phosphor-icons/react";
import { useSportFilter } from "@/components/SportFilter";
import { FocusStats, ShortNote, SquadBadge, tagsShowScore } from "@/components/Squad";
import { Card, EmptyState, ErrorNote, ListSkeleton, PageHeader, SportTag } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { averageText } from "@/lib/sportStats";
import { useLoad } from "@/lib/useLoad";

// The backend sends a scout only squad members who are Ready. Nothing here filters or hides anyone.
export default function ScoutSquadsPage() {
  const { sport } = useSportFilter();
  const { data, error, loading, reload } = useLoad(() => api.squads.list());
  const squads = (data?.squads ?? []).filter((s) => !sport || s.sport === sport);

  return (
    <>
      <PageHeader title="Trial squads" subtitle="The squads the coaches picked, with each player's average match score." />

      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
      ) : squads.length === 0 ? (
        <EmptyState
          icon={<UsersThree size={32} aria-hidden />}
          title={sport ? `No ${sport} squad yet` : "No squad yet"}
          body="A squad appears here once a coach picks one."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {squads.map((s) => (
            <Card key={s.id}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
                <div className="flex flex-col gap-1">
                  <h2 className="title-2 text-ink">{formatDate(s.date)}</h2>
                  <SportTag sport={s.sport} />
                </div>
                <SquadBadge status={s.status} />
              </div>
              {s.short && (
                <div className="p-4 pb-0">
                  <ShortNote sport={s.sport} count={s.members.length} />
                </div>
              )}
              <ol aria-label={`${s.sport} squad`}>
                {s.members.map((m, i) => (
                  <li key={m.playerId} className="flex items-center gap-3 border-t border-line p-4 first:border-t-0">
                    <span className="w-6 shrink-0 text-center title-3 text-muted tabular-nums">{i + 1}</span>
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                      <Link href={`/scout/players/${m.playerId}`} className="max-w-full truncate title-3 text-ink hover:text-accent-ink">
                        {m.playerName}
                      </Link>
                      <FocusStats sport={s.sport} position={m.position} focus={m.focus} />
                    </div>
                    {!tagsShowScore(s.sport, m.focus) && <span className="max-w-[40%] text-right body-5 text-ink-2 tabular-nums">{averageText(s.sport, m.average)}</span>}
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
