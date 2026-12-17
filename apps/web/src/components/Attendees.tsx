"use client";
import { useWorkspace } from "@cohivra/shared/react";
import { AddPerson } from "./AddPerson";

export function Attendees({ value, disabled, compact, onChange }: { value: string[]; disabled?: boolean; compact?: boolean; onChange: (ids: string[]) => void }) {
  const { data } = useWorkspace();
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="eyebrow mb-1.5 px-1">Attendees</legend>
      <div className="flex flex-wrap gap-2">
        {data.members.map((m) => (
          <label key={m.user_id} className={`pressable flex cursor-pointer items-center rounded-full bg-sunken pl-2 font-medium has-checked:bg-accent-soft ${compact ? "min-h-9 gap-2 pr-3 text-sm" : "min-h-11 gap-2.5 py-1.5 pr-4 text-[0.9375rem]"}`}>
            <input type="checkbox" className="check" checked={value.includes(m.user_id)} onChange={(e) => onChange(e.target.checked ? [...value, m.user_id] : value.filter((x) => x !== m.user_id))} />
            {m.full_name}
          </label>
        ))}
      </div>
      {!disabled && <AddPerson compact={compact} onAddedMany={(ids) => onChange([...new Set([...value, ...ids])])} />}
    </fieldset>
  );
}
