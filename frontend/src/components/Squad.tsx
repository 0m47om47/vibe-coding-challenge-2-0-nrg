import Link from "next/link";
import { CaretRight, Lock, PencilSimple, Warning } from "@phosphor-icons/react";
import { Badge, SportTag, cx } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { POSITIONS, SCORE_STATS, SQUAD_SIZE, averageText, focusText } from "@/lib/sportStats";
import type { FocusStat, Sport, Squad, SquadStatus } from "@/types";

export const SquadBadge = ({ status }: { status: SquadStatus }) =>
  status === "draft" ? (
    <Badge tone="open" icon={<PencilSimple size={14} aria-hidden />}>
      Draft, can change
    </Badge>
  ) : (
    <Badge icon={<Lock size={14} aria-hidden />}>Locked</Badge>
  );

/** Says plainly that a squad has fewer than five. */
export function ShortNote({ sport, count }: { sport: Sport; count: number }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border-l-4 border-bad-line bg-alert px-3 py-2 body-5 text-bad">
      <Warning size={20} weight="fill" aria-hidden className="shrink-0" />
      <span>
        Short squad: {count} of {SQUAD_SIZE} places filled. Only Ready {sport} players can be picked.
      </span>
    </p>
  );
}

export const rankedBy = (sport: Sport) => `Ranked by average ${SCORE_STATS[sport].many} a match.`;

/** One squad in a list: date, sport, size and state. */
export function SquadRow({ squad, href }: { squad: Squad; href: string }) {
  return (
    <Link
      href={href}
      className="motion-base flex items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4 hover:bg-raised active:scale-[0.99]"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className="title-3 text-ink">{formatDate(squad.date)}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <SportTag sport={squad.sport} />
          <span className="caption-5 text-muted">
            {squad.members.length} of {SQUAD_SIZE} picked
          </span>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        {squad.short && <Badge tone="absent">Short</Badge>}
        <SquadBadge status={squad.status} />
        <CaretRight size={16} className="text-muted" aria-hidden />
      </div>
    </Link>
  );
}

/** A player's position and the stats that matter for it. The one to read first is filled in; the others stay plain. */
export function FocusStats({ sport, position, focus }: { sport: Sport; position?: string; focus: FocusStat[] }) {
  if (Object.keys(POSITIONS[sport]).length === 0) return null; // badminton and table tennis have none
  if (!position) return <p className="caption-5 text-muted">No position set</p>;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge>{position}</Badge>
      {focus.map((f) => (
        <span
          key={f.key}
          data-highlight={f.highlight}
          className={cx(
            "rounded-md border px-2 py-0.5 tabular-nums",
            f.highlight ? "border-primary bg-primary caption-3 text-on-primary" : "border-line caption-4 text-muted"
          )}
        >
          {focusText(sport, f.key, f.average)}
          {f.highlight && focus.length > 1 && <span className="sr-only"> (strongest)</span>}
        </span>
      ))}
    </div>
  );
}

/** "Bowler, 2.5 wickets a match", for places that only take text, such as a menu option. */
export function focusSummary(sport: Sport, position: string | undefined, focus: FocusStat[], average: number | null) {
  const top = focus.find((f) => f.highlight) ?? focus[0];
  return top ? `${position}, ${focusText(sport, top.key, top.average)}` : averageText(sport, average);
}

/** True when the position tags already show the match score, so it is not written twice. */
export function tagsShowScore(sport: Sport, focus: FocusStat[]) {
  const keys = SCORE_STATS[sport].keys;
  return keys.length === 1 && focus.some((f) => f.key === keys[0]);
}
