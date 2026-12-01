import { useRef } from "react";
import { PACE_PRESETS, PaceId } from "@/lib/rateLimit/ImportPacer";
import { cn } from "@/lib/utils";

const PRESETS = Object.values(PACE_PRESETS);

const PacePicker = ({
  pace,
  onChange,
  disabled = false,
  aside,
  note,
}: {
  pace: PaceId;
  onChange?: (pace: PaceId) => void;
  disabled?: boolean;
  aside?: string;
  note?: string;
}) => {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const preset = PACE_PRESETS[pace];

  // Radio-group keyboard behaviour: arrows move the selection.
  const move = (from: number, step: number) => {
    const next = (from + step + PRESETS.length) % PRESETS.length;
    onChange?.(PRESETS[next].id);
    buttons.current[next]?.focus();
  };

  return (
    <section aria-labelledby="pace-heading" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="pace-heading" className="text-[15px] font-extrabold">
          Pace
        </h2>
        {aside && <span className="text-sm text-muted-foreground">{aside}</span>}
      </div>
      <div
        role="radiogroup"
        aria-labelledby="pace-heading"
        className="grid grid-cols-3 gap-1 rounded-full bg-secondary p-1"
      >
        {PRESETS.map((option, index) => {
          const checked = option.id === pace;
          return (
            <button
              key={option.id}
              ref={(el) => {
                buttons.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange?.(option.id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                  e.preventDefault();
                  move(index, 1);
                } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                  e.preventDefault();
                  move(index, -1);
                }
              }}
              className={cn(
                "h-11 rounded-full text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                checked
                  ? "bg-foreground font-extrabold text-background"
                  : "font-semibold text-foreground hover:bg-border/60 disabled:opacity-50 disabled:hover:bg-transparent",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <p
        className={cn(
          "text-sm",
          pace === "fast" ? "text-warn-text" : "text-muted-foreground",
        )}
      >
        Up to {preset.maxPerHour.toLocaleString()} posts an hour and{" "}
        {preset.maxPerDay.toLocaleString()} a day. {preset.description}
      </p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </section>
  );
};

export default PacePicker;
