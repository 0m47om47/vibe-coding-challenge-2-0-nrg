import { useAuth } from "@/components/AuthProvider";
import { Field, inputClass } from "@/components/ui";
import { POSITIONS } from "@/lib/sportStats";
import { SPORTS, type Sport } from "@/types";

export function SportSelect<T extends Sport | "">({
  value,
  onChange,
  allLabel,
  disabled,
}: {
  value: T;
  onChange: (v: T) => void;
  /** When set, adds an option with this label whose value is "" (for filters). */
  allLabel?: string;
  disabled?: boolean;
}) {
  // Signed in: only the sports this academy runs. Signed out (public pages): all of them.
  const { user } = useAuth();
  const sports = user?.academy.sports ?? SPORTS;
  return (
    <select
      className={inputClass}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {allLabel && (
        <option value="" className="bg-surface text-ink">
          {allLabel}
        </option>
      )}
      {sports.map((s) => (
        <option key={s} value={s} className="bg-surface text-ink">
          {s}
        </option>
      ))}
    </select>
  );
}

/** The positions of one sport, with "Not set". Renders nothing for a sport without positions. */
export function PositionField({ sport, value, onChange, label = "Position" }: { sport: Sport; value: string; onChange: (v: string) => void; label?: string }) {
  const names = Object.keys(POSITIONS[sport]);
  if (names.length === 0) return null;
  return (
    <Field label={label}>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not set</option>
        {names.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Optional second sport and the position in it. "" means none. */
export function SecondSportFields({
  main,
  sport,
  position,
  onChange,
}: {
  main: Sport;
  sport: Sport | "";
  position: string;
  onChange: (sport: Sport | "", position: string) => void;
}) {
  const { user } = useAuth();
  const others = (user?.academy.sports ?? SPORTS).filter((s) => s !== main);
  if (others.length === 0) return null;
  return (
    <>
      <Field label="Second sport" hint="Optional">
        <select className={inputClass} value={sport} onChange={(e) => onChange(e.target.value as Sport | "", "")}>
          <option value="">None</option>
          {others.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>
      {sport && <PositionField label="Second position" sport={sport} value={position} onChange={(v) => onChange(sport, v)} />}
    </>
  );
}
