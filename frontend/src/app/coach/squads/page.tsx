"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { UsersThree } from "@phosphor-icons/react";
import { useAuth } from "@/components/AuthProvider";
import { useSportFilter } from "@/components/SportFilter";
import { SportSelect } from "@/components/SportSelect";
import { FocusStats, ShortNote, SquadRow, rankedBy } from "@/components/Squad";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, LinkButton, ListSkeleton, PageHeader, inputClass } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { pctLabel, todayISO } from "@/lib/format";
import { SQUAD_SIZE, averageText } from "@/lib/sportStats";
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
  // The coach's own choice of names. null = the suggestion (the top 5) is untouched.
  const [custom, setCustom] = useState<string[] | null>(null);
  useEffect(() => {
    setFormError(null);
    setCustom(null);
  }, [date, sport]);

  const preview = useLoad(() => (date ? api.squads.preview(sport, date).then((r) => r.preview) : Promise.resolve(null)), [sport, date]);
  const list = useLoad(() => api.squads.list());
  const squads = (list.data?.squads ?? []).filter((s) => !filter || s.sport === filter);
  const p = preview.data;

  const ranked = p ? [...p.picks, ...p.out] : [];
  const suggested = p?.picks.map((c) => c.playerId) ?? [];
  const chosen = custom ?? suggested;
  const full = chosen.length >= SQUAD_SIZE;
  const untouched = ranked.every((c) => chosen.includes(c.playerId) === suggested.includes(c.playerId));
  const choosing = !!p && !p.squadId; // a date that already has a squad only shows the ranking

  function toggle(playerId: string) {
    setFormError(null);
    setCustom(chosen.includes(playerId) ? chosen.filter((id) => id !== playerId) : [...chosen, playerId]);
  }

  async function pick() {
    setFormError(null);
    setBusy(true);
    try {
      const { squad } = await api.squads.create({ date, sport, playerIds: chosen });
      router.push(`/coach/squads/${squad.id}`);
    } catch (err) {
      setFormError(errorMessage(err));
      setBusy(false);
    }
  }

  const row = (c: SquadCandidate, n: number) => {
    const isIn = chosen.includes(c.playerId);
    return (
      <li key={c.playerId} className="flex flex-wrap items-center gap-3 border-t border-line p-4 first:border-t-0 sm:px-6">
        <span className="w-6 shrink-0 text-center title-3 text-muted tabular-nums">{n}</span>
        <div className="min-w-0 flex-1 basis-44">
          <p className="truncate title-3 text-ink">{c.playerName}</p>
          <div className="mt-1 flex flex-col gap-1">
            <FocusStats sport={p!.sport} position={c.position} focus={c.focus} />
            {/* With a position, only its own stats are shown: a bowler's runs stay out of the way. */}
            {!c.position && <p className="caption-5 text-muted">{averageText(p!.sport, c.average)}</p>}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <p className="w-28 text-right caption-5 text-muted tabular-nums">{pctLabel(c.attendancePct)} attendance</p>
          <span className="flex w-10 justify-center">
            <Badge tone={isIn ? "present" : "neutral"}>{isIn ? "In" : "Out"}</Badge>
          </span>
          {choosing && (
            <Button
              size="sm"
              variant={isIn ? "secondary" : "primary"}
              className="w-24 shrink-0"
              aria-label={isIn ? `Take ${c.playerName} out` : `Take ${c.playerName} in`}
              disabled={busy || (!isIn && full)}
              onClick={() => toggle(c.playerId)}
            >
              {isIn ? "Take out" : "Take in"}
            </Button>
          )}
        </div>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title="Trial squads"
        subtitle="Pick up to five Ready players of one sport for one date. The top five are suggested, and you can change names until you lock the squad."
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
                    {choosing && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="title-3 text-ink" aria-live="polite">
                          {chosen.length} of {SQUAD_SIZE} taken in
                          {full && ranked.length > SQUAD_SIZE && <span className="ml-2 caption-5 text-muted">Take someone out to bring in another</span>}
                        </p>
                        <div className="flex gap-2">
                          <Button size="sm" variant="ghost" disabled={busy || untouched} onClick={() => setCustom(null)}>
                            Reset to top {SQUAD_SIZE}
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy || chosen.length === 0} onClick={() => setCustom([])}>
                            Clear all
                          </Button>
                        </div>
                      </div>
                    )}
                    {(choosing ? chosen.length < SQUAD_SIZE : p.short) && (
                      <ShortNote sport={p.sport} count={choosing ? chosen.length : p.picks.length} />
                    )}
                  </div>
                  <ol aria-label="Ranking" className="border-t border-line">
                    {ranked.map((c, i) => row(c, i + 1))}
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
                      <Button variant="action" busy={busy} disabled={chosen.length === 0} onClick={pick}>
                        <UsersThree size={18} aria-hidden />
                        {busy
                          ? "Picking"
                          : chosen.length === 0
                            ? "Take at least one player in"
                            : chosen.length < SQUAD_SIZE
                              ? `Pick this short squad of ${chosen.length}`
                              : untouched
                                ? `Pick the top ${SQUAD_SIZE}`
                                : `Pick these ${SQUAD_SIZE}`}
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
