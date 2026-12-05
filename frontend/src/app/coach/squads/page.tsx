"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { UsersThree } from "@phosphor-icons/react";
import { useAuth } from "@/components/AuthProvider";
import { useSportFilter } from "@/components/SportFilter";
import { SportSelect } from "@/components/SportSelect";
import { ShortNote, SquadRow, rankedBy } from "@/components/Squad";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, LinkButton, ListSkeleton, PageHeader, inputClass } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { pctLabel, todayISO } from "@/lib/format";
import { averageText } from "@/lib/sportStats";
import { useLoad } from "@/lib/useLoad";
import type { Sport, SquadCandidate } from "@/types";

export default function SquadsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { sport: filter } = useSportFilter();
  const [date, setDate] = useState(todayISO());
  const [sport, setSport] = useState<Sport>(user?.academy.sports[0] ?? "Football");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    if (filter) setSport(filter);
  }, [filter]);
  useEffect(() => setFormError(null), [date, sport]);

  const preview = useLoad(() => (date ? api.squads.preview(sport, date).then((r) => r.preview) : Promise.resolve(null)), [sport, date]);
  const list = useLoad(() => api.squads.list());
  const squads = (list.data?.squads ?? []).filter((s) => !filter || s.sport === filter);
  const p = preview.data;

  async function pick() {
    setFormError(null);
    setBusy(true);
    try {
      const { squad } = await api.squads.create({ date, sport });
      router.push(`/coach/squads/${squad.id}`);
    } catch (err) {
      setFormError(errorMessage(err));
      setBusy(false);
    }
  }

  const row = (c: SquadCandidate, n: number, isIn: boolean) => (
    <li key={c.playerId} className="flex items-center gap-3 border-t border-line p-4 first:border-t-0 sm:px-6">
      <span className="w-6 shrink-0 text-center title-3 text-muted tabular-nums">{n}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate title-3 text-ink">{c.playerName}</p>
        <p className="caption-5 text-muted">
          {averageText(p!.sport, c.average)}, {pctLabel(c.attendancePct)} attendance
        </p>
      </div>
      <Badge tone={isIn ? "present" : "neutral"}>{isIn ? "In" : "Out"}</Badge>
    </li>
  );

  return (
    <>
      <PageHeader
        title="Trial squads"
        subtitle="Pick five Ready players of one sport for one date. You can change names until you lock the squad."
      />

      <Card className="mb-8">
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <Field label="Trial date">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Sport">
            <SportSelect value={sport} onChange={setSport} />
          </Field>
        </div>

        <div className="border-t border-line">
          {!date ? (
            <p className="p-4 body-5 text-ink-2 sm:px-6">Pick a date to see the ranking.</p>
          ) : preview.loading ? (
            <div className="p-4">
              <ListSkeleton rows={3} />
            </div>
          ) : preview.error || !p ? (
            <div className="p-4">
              <ErrorNote onRetry={preview.reload}>{preview.error ?? "Could not load the ranking."}</ErrorNote>
            </div>
          ) : (
            <>
              {p.picks.length === 0 ? (
                <p className="p-4 body-5 text-ink-2 sm:px-6">
                  No {p.sport} player is Ready and free on this date, so there is no squad to pick. Ready means at least 75% attendance and at
                  least 2 matches.
                </p>
              ) : (
                <>
                  <div className="flex flex-col gap-3 p-4 sm:px-6">
                    <p className="body-5 text-ink-2">{rankedBy(p.sport)} Only Ready players are listed.</p>
                    {p.short && <ShortNote sport={p.sport} count={p.picks.length} />}
                  </div>
                  <ol aria-label="Ranking" className="border-t border-line">
                    {p.picks.map((c, i) => row(c, i + 1, true))}
                    {p.out.map((c, i) => row(c, p.picks.length + i + 1, false))}
                  </ol>
                </>
              )}
              {(p.squadId || p.picks.length > 0) && (
                <div className="flex flex-col gap-3 border-t border-line p-4 sm:px-6">
                  {formError && <ErrorNote>{formError}</ErrorNote>}
                  {p.squadId ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="body-5 text-ink-2">A {p.sport} squad already exists for this date.</p>
                      <LinkButton href={`/coach/squads/${p.squadId}`}>Open that squad</LinkButton>
                    </div>
                  ) : (
                    <div>
                      <Button variant="action" busy={busy} onClick={pick}>
                        <UsersThree size={18} aria-hidden />
                        {busy ? "Picking" : p.short ? `Pick this short squad of ${p.picks.length}` : "Pick the top 5"}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      <h2 className="title-2 mb-3 text-ink">All squads</h2>
      {list.loading ? (
        <ListSkeleton rows={2} />
      ) : list.error ? (
        <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote>
      ) : squads.length === 0 ? (
        <EmptyState
          icon={<UsersThree size={32} aria-hidden />}
          title={filter ? `No ${filter} squads yet` : "No squads yet"}
          body="Choose a date and sport above, check the ranking, then pick the squad."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {squads.map((s) => (
            <li key={s.id}>
              <SquadRow squad={s} href={`/coach/squads/${s.id}`} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
