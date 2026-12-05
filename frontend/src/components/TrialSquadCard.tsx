"use client";

import { SquadBadge } from "@/components/Squad";
import { Badge, Card, ErrorNote, ListSkeleton, SportTag } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { averageText } from "@/lib/sportStats";
import { useLoad } from "@/lib/useLoad";

// A player's own result for each trial squad in their sport: in or out, and their own average. No one else's.
export function TrialSquadCard() {
  const { data, error, loading, reload } = useLoad(() => api.squads.mine());
  const results = data?.results ?? [];

  return (
    <Card className="mb-6">
      <h2 className="border-b border-line p-4 title-2 text-ink">Trial squad</h2>
      {loading ? (
        <div className="p-4">
          <ListSkeleton rows={1} />
        </div>
      ) : error ? (
        <div className="p-4">
          <ErrorNote onRetry={reload}>{error}</ErrorNote>
        </div>
      ) : results.length === 0 ? (
        <p className="p-4 body-5 text-ink-2">No trial squad has been picked for your sport yet.</p>
      ) : (
        <ul>
          {results.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4 first:border-t-0">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-3 title-3 text-ink">
                  {formatDate(r.date)}
                  <SportTag sport={r.sport} />
                </p>
                <p className="caption-5 text-muted">Your average: {averageText(r.sport, r.average)}</p>
                {r.elsewhere && <p className="caption-5 text-muted">You are in the {r.elsewhere} squad on this date.</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={r.in ? "ready" : "neutral"}>{r.in ? "You are in" : "You are out"}</Badge>
                <SquadBadge status={r.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
