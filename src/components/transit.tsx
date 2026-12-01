// Shared pieces of Porto's "Transit" look: the import is a route from your X
// archive to Bluesky, the steps are stations on it, and the amber marker is
// "you are here".
import React, { useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export const PortoMark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
    <circle cx="14" cy="14" r="14" className="fill-primary" />
    <path
      d="M8 14h11M15 9.5l4.5 4.5-4.5 4.5"
      stroke="#ffffff"
      strokeWidth="2.6"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const initialsFor = (handle: string) =>
  (handle.replace(/^@/, "").match(/[a-z0-9]/gi) ?? ["?"])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** The account's Bluesky profile picture, or its initials if there is none. */
export const Avatar = ({
  handle,
  src,
  className,
}: {
  handle: string;
  src?: string;
  className?: string;
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const base = "size-8 shrink-0 rounded-full";

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={cn(base, "bg-tint object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        base,
        "grid place-items-center bg-tint text-[13px] font-extrabold text-tint-foreground",
        className,
      )}
    >
      {initialsFor(handle)}
    </span>
  );
};

// done: passed (blue, check). current: you are here (blue, white centre).
// upcoming: not reached yet (grey ring). stop: a stop on a drawn line (blue ring).
type StationState = "done" | "current" | "upcoming" | "stop";

const Station = ({ state }: { state: StationState }) => {
  if (state === "done") {
    return (
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground"
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (state === "current") {
    return (
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-full bg-primary"
      >
        <span className="size-2.5 rounded-full bg-primary-foreground" />
      </span>
    );
  }
  if (state === "stop") {
    return (
      <span
        aria-hidden="true"
        className="size-7 rounded-full border-[5px] border-primary bg-background"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="size-7 rounded-full border-4 border-input bg-background"
    />
  );
};

const STATIONS = [
  { id: "archive", label: "Archive" },
  { id: "choose", label: "Choose" },
  { id: "import", label: "Import" },
] as const;

export type StationId = (typeof STATIONS)[number]["id"];

export const RouteStepper = ({ current }: { current: StationId }) => {
  const currentIndex = STATIONS.findIndex((s) => s.id === current);
  const fraction = currentIndex / (STATIONS.length - 1);

  return (
    <nav aria-label="Steps" className="relative">
      <div
        aria-hidden="true"
        className="absolute inset-x-3.5 top-[11px] h-1.5 rounded-full bg-track"
      />
      <div
        aria-hidden="true"
        className="absolute left-3.5 top-[11px] h-1.5 rounded-full bg-primary transition-[width] duration-500"
        style={{ width: `calc((100% - 28px) * ${fraction})` }}
      />
      <ol className="relative flex justify-between">
        {STATIONS.map((station, index) => {
          const state: StationState =
            index < currentIndex
              ? "done"
              : index === currentIndex
                ? "current"
                : "upcoming";
          return (
            <li
              key={station.id}
              aria-current={state === "current" ? "step" : undefined}
              className={cn(
                "flex flex-col gap-1.5",
                index === 0
                  ? "items-start"
                  : index === STATIONS.length - 1
                    ? "items-end"
                    : "items-center",
              )}
            >
              <Station state={state} />
              <span
                className={cn(
                  "text-sm",
                  state === "current"
                    ? "font-extrabold"
                    : "font-semibold text-muted-foreground",
                )}
              >
                {station.label}
                {state === "done" && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

/** The import as a route: filled to `value` percent, marker at the front. */
export const RouteProgress = ({
  value,
  label,
  from = "Your archive",
  to = "Bluesky",
  decorative = false,
}: {
  value: number;
  label: string;
  from?: string;
  to?: string;
  decorative?: boolean;
}) => {
  const pct = Math.min(100, Math.max(0, value));
  const a11y = decorative
    ? { "aria-hidden": true as const }
    : {
        role: "progressbar",
        "aria-label": label,
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": Math.round(pct),
      };

  return (
    <div>
      <div {...a11y} className="relative h-7">
        <div className="absolute inset-x-0 top-2 h-3 rounded-full bg-track" />
        <div
          className="absolute left-0 top-2 h-3 rounded-full bg-primary transition-[width] duration-700"
          style={{ width: `${pct}%` }}
        />
        <span className="absolute right-0 top-0.5 size-6 rounded-full border-[5px] border-input bg-background" />
        <span
          className="absolute top-0 size-7 rounded-full border-[6px] border-primary bg-background transition-[left] duration-700"
          style={{ left: `clamp(0px, calc(${pct}% - 14px), calc(100% - 28px))` }}
        />
      </div>
      <div className="mt-2 flex justify-between text-[13px] font-semibold text-muted-foreground">
        <span>{from}</span>
        <span>{to}</span>
      </div>
    </div>
  );
};

/** The finished route: every station passed, arrived at Bluesky. */
export const RouteArrived = () => (
  <div
    role="img"
    aria-label="All steps done; your tweets have arrived on Bluesky"
    className="relative h-[132px]"
  >
    <div className="absolute left-0 right-12 top-[54px] h-3 rounded-full bg-primary" />
    {[
      { left: "0%", label: "Archive", align: "items-start" },
      { left: "28%", label: "Choose", align: "items-center" },
      { left: "56%", label: "Import", align: "items-center" },
    ].map((stop) => (
      <div
        key={stop.label}
        className={cn("absolute top-[50px] flex flex-col gap-2.5", stop.align)}
        style={{ left: stop.left }}
      >
        <span className="size-5 rounded-full border-4 border-primary bg-background" />
        <span className="text-[13px] font-semibold text-muted-foreground">
          {stop.label}
        </span>
      </div>
    ))}
    <span className="absolute right-2 top-2 grid size-[104px] place-items-center rounded-full bg-primary text-primary-foreground">
      <Check className="size-12" strokeWidth={3.2} />
    </span>
  </div>
);

/** A short vertical route: one station per step, the first marked "here". */
export const RouteList = ({
  stops,
}: {
  stops: Array<{ title: string; text: string }>;
}) => (
  // The line runs from the first station and ends at the last one. Each stop
  // draws the segment down to the next station's centre (row gap 20px +
  // station radius 14px = 34px below its own bottom edge).
  <ol className="flex flex-col gap-5">
    {stops.map((stop, index) => (
      <li
        key={stop.title}
        className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-4"
      >
        {index < stops.length - 1 && (
          <span
            aria-hidden="true"
            className="absolute top-3.5 bottom-[-34px] left-[11px] w-1.5 bg-primary"
          />
        )}
        {/* Positioned so the station paints above the line segment. */}
        <span className="relative grid size-7">
          <Station state={index === 0 ? "current" : "stop"} />
        </span>
        <div className="min-w-0">
          <div className="text-[17px] leading-7 font-extrabold">
            {stop.title}
          </div>
          <div className="text-muted-foreground">{stop.text}</div>
        </div>
      </li>
    ))}
  </ol>
);

export const CheckItem = ({
  ok,
  children,
}: {
  ok: boolean;
  children: React.ReactNode;
}) => (
  <li className="flex items-start gap-2 text-sm">
    <span
      aria-hidden="true"
      className={cn(
        "mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full text-white",
        ok ? "bg-success" : "bg-destructive",
      )}
    >
      {ok ? (
        <Check className="size-3" strokeWidth={3.5} />
      ) : (
        <X className="size-3" strokeWidth={3.5} />
      )}
    </span>
    <span className="sr-only">{ok ? "Found: " : "Missing: "}</span>
    <span className="min-w-0">{children}</span>
  </li>
);

export const PageTitle = ({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) => (
  <div className="flex flex-col gap-1">
    <h1 className="text-[30px] leading-[1.1] font-extrabold tracking-[-0.02em]">
      {title}
    </h1>
    {children && <p className="text-muted-foreground">{children}</p>}
  </div>
);
