"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Lock, Trash } from "@phosphor-icons/react";
import { ElsewhereList, FocusStats, ShortNote, SquadBadge, focusSummary, rankedBy } from "@/components/Squad";
import { Badge, Button, Card, ErrorNote, ListSkeleton, PageHeader, cx, inputClass } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { SQUAD_SIZE, averageText } from "@/lib/sportStats";
import { useLoad } from "@/lib/useLoad";
import type { SquadDetail } from "@/types";

export default function SquadPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, setData, error, loading, reload } = useLoad(() => api.squads.get(id).then((r) => r.squad), [id]);
  const [changing, setChanging] = useState<string | null>(null); // playerId whose place is being changed
  const [swapIn, setSwapIn] = useState("");
  const [addIn, setAddIn] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"lock" | "discard" | null>(null);

  const squad: SquadDetail | null = data;
  const draft = squad?.status === "draft";

  function startChange(playerId: string | null) {
    setChanging(playerId);
    setSwapIn("");
    setActionError(null);
  }

  async function run(action: () => Promise<void>) {
    setActionError(null);
    setBusy(true);
    try {
      await action();
      startChange(null);
      setAddIn("");
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  }

  const change = (body: { out?: string; in?: string }) => run(async () => setData((await api.squads.change(id, body)).squad));
  const lock = () => run(async () => setData((await api.squads.lock(id)).squad));
  const discard = () =>
    run(async () => {
      await api.squads.discard(id);
      router.replace("/coach/squads");
    });

  const options = squad && (
    <>
      <option value="">Choose a Ready player</option>
      {squad.available.map((c) => (
        <option key={c.playerId} value={c.playerId}>
          {c.playerName} ({focusSummary(squad.sport, c.position, c.focus, c.average)})
        </option>
      ))}
    </>
  );

  return (
    <>
      <Link
        href="/coach/squads"
        className="motion-base mb-4 inline-flex items-center gap-2 rounded-lg px-2 py-1 caption-1 text-ink-2 hover:bg-hover hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden />
        All squads
      </Link>

      {loading ? (
        <ListSkeleton />
      ) : error || !squad ? (
        <ErrorNote onRetry={reload}>{error ?? "Squad not found."}</ErrorNote>
      ) : (
        <>
          <PageHeader title={`${squad.sport} trial squad`} subtitle={formatDate(squad.date)} action={<SquadBadge status={squad.status} />} />

          <div className="mb-4 flex flex-col gap-3">
            {!draft && (
              <p className="flex items-start gap-2 rounded-xl border border-line bg-surface p-4 body-5 text-ink-2">
                <Lock size={18} aria-hidden className="mt-0.5 shrink-0" />
                This squad is locked. The names and averages stay as they are.
              </p>
            )}
            {squad.short && <ShortNote sport={squad.sport} count={squad.members.length} />}
            {actionError && <ErrorNote>{actionError}</ErrorNote>}
          </div>

          <Card>
            <p className="border-b border-line p-4 body-5 text-ink-2">
              {squad.members.length} of {SQUAD_SIZE} picked. {rankedBy(squad.sport)}
            </p>
            <ol aria-label="Squad">
              {squad.members.map((m, i) => (
                <li key={m.playerId} className="flex flex-col gap-3 border-t border-line p-4 first:border-t-0">
                  <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                    <span className="row-span-2 self-start pt-1 text-center title-3 text-muted tabular-nums sm:self-center sm:pt-0">{i + 1}</span>
                    <Link href={`/coach/players/${m.playerId}`} className="block truncate title-3 text-ink hover:text-accent-ink">
                      {m.playerName}
                    </Link>
                    <div className="flex items-center justify-end gap-2 sm:row-span-2">
                      {!m.ready && <Badge tone="absent">No longer Ready</Badge>}
                      {draft && changing !== m.playerId && (
                        <Button size="sm" variant="secondary" aria-label={`Change ${m.playerName}`} onClick={() => startChange(m.playerId)}>
                          Change
                        </Button>
                      )}
                    </div>
                    <div className="col-span-2 col-start-2 min-w-0 sm:col-span-1">
                      <FocusStats sport={squad.sport} position={m.position} focus={m.focus} />
                      {!m.position && <p className="caption-5 text-muted">{averageText(squad.sport, m.average)}</p>}
                    </div>
                  </div>
                  {draft && changing === m.playerId && (
                    <div className="flex flex-col gap-2 sm:pl-9">
                      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        <select
                          aria-label={`Replace ${m.playerName} with`}
                          className={cx(inputClass, "sm:max-w-sm")}
                          value={swapIn}
                          onChange={(e) => setSwapIn(e.target.value)}
                          disabled={squad.available.length === 0}
                        >
                          {options}
                        </select>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" busy={busy} disabled={!swapIn} onClick={() => change({ out: m.playerId, in: swapIn })}>
                            Swap
                          </Button>
                          <Button size="sm" variant="danger" busy={busy} disabled={squad.members.length === 1} onClick={() => change({ out: m.playerId })}>
                            Remove
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => startChange(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                      {squad.available.length === 0 && <p className="caption-5 text-muted">No other Ready player is free to swap in.</p>}
                    </div>
                  )}
                </li>
              ))}
            </ol>
            <ElsewhereList players={squad.elsewhere} />
            {draft && squad.members.length < SQUAD_SIZE && squad.available.length > 0 && (
              <div className="flex flex-col gap-2 border-t border-line p-4 sm:flex-row sm:items-center">
                <select aria-label="Add a player" className={cx(inputClass, "sm:max-w-sm")} value={addIn} onChange={(e) => setAddIn(e.target.value)}>
                  {options}
                </select>
                <Button size="sm" busy={busy} disabled={!addIn} onClick={() => change({ in: addIn })}>
                  Add to squad
                </Button>
              </div>
            )}
          </Card>

          {draft && squad.available.length > 0 && (
            <p className="mt-3 body-5 text-ink-2">
              Ready but out: {squad.available.map((c) => `${c.playerName} (${focusSummary(squad.sport, c.position, c.focus, c.average)})`).join("; ")}.
            </p>
          )}

          {draft && (
            <div className="mt-6">
              {confirming ? (
                <div
                  role="alertdialog"
                  aria-label={confirming === "lock" ? "Confirm locking" : "Confirm discarding"}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
                >
                  <p className="body-4 text-ink">
                    {confirming === "lock"
                      ? "Lock this squad? After this no name can be changed."
                      : "Discard this draft? You can pick a new squad for the date afterwards."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button busy={busy} variant={confirming === "lock" ? "primary" : "danger"} onClick={confirming === "lock" ? lock : discard}>
                      {confirming === "lock" ? "Yes, lock squad" : "Yes, discard"}
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirming(null)} disabled={busy}>
                      Keep editing
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setConfirming("lock")}>
                    <Lock size={18} aria-hidden />
                    Lock squad
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming("discard")}>
                    <Trash size={18} aria-hidden />
                    Discard draft
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
