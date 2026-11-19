import React from "react";

export interface LocationItem {
  id: number;
  name: string;
  floor?: string | null;
  is_active?: boolean;
}

interface LocationRadioChipsProps {
  locations: LocationItem[];
  value: number;
  onChange: (id: number) => void;
  required?: boolean;
  disabled?: boolean;
}

export function LocationRadioChips({
  locations,
  value,
  onChange,
  required = true,
  disabled = false,
}: LocationRadioChipsProps) {
  return (
    <fieldset className="space-y-2 border-0 p-0 m-0">
      <legend className="field-label mb-2">
        Di mana lokasinya? {required && <span className="text-[var(--danger)]">*</span>}
      </legend>

      <div className="flex flex-wrap gap-2 pt-1" role="radiogroup">
        {locations.map((loc) => {
          const isSelected = value === loc.id;
          const labelText = loc.name + (loc.floor ? ` (${loc.floor})` : "");

          return (
            <label
              key={loc.id}
              className={`inline-flex items-center justify-center rounded-[10px] px-3.5 py-2 text-sm cursor-pointer transition-colors border-[1.5px] min-h-[44px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--teal)] has-[:focus-visible]:outline-offset-2 ${
                isSelected
                  ? "bg-[var(--sage-l)] border-[var(--teal)] text-[var(--teal-d)] font-bold"
                  : "bg-white border-[var(--field)] text-[var(--ink)] font-medium hover:border-[var(--teal)]"
              } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
            >
              <input
                type="radio"
                name="locationId"
                value={loc.id}
                checked={isSelected}
                onChange={() => onChange(loc.id)}
                disabled={disabled}
                className="sr-only"
                required={required && value === 0}
              />
              <span>{labelText}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
