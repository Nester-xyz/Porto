// Porto's toasts: a card that drops in from the top, with a thin route line
// along the bottom that drains as the toast's time runs out. Hovering or
// focusing a toast pauses it.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, Copy, Info, X } from "lucide-react";
import {
  ToastContext,
  ToastOptions,
  ToastTone,
} from "@/hooks/useToast";
import { cn } from "@/lib/utils";

type ToastRecord = Required<Pick<ToastOptions, "title" | "duration">> &
  ToastOptions & { id: string; tone: ToastTone };

const MAX_TOASTS = 3;
const DEFAULT_DURATION: Record<ToastTone, number> = {
  error: 10_000,
  info: 5_000,
  success: 5_000,
};

const TONE_STYLES: Record<
  ToastTone,
  { icon: typeof Info; badge: string; line: string }
> = {
  error: { icon: AlertCircle, badge: "bg-destructive", line: "bg-destructive" },
  success: { icon: Check, badge: "bg-success", line: "bg-success" },
  info: { icon: Info, badge: "bg-primary", line: "bg-primary" },
};

const ToastCard = ({
  toast,
  onDismiss,
}: {
  toast: ToastRecord;
  onDismiss: (id: string) => void;
}) => {
  const { id, tone, title, description, detail, duration } = toast;
  const [paused, setPaused] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const remaining = useRef(duration);
  const timed = Number.isFinite(duration);
  const style = TONE_STYLES[tone];
  const Icon = style.icon;

  // Count down only while not paused, keeping the time already used.
  useEffect(() => {
    if (!timed || paused) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => onDismiss(id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [id, onDismiss, paused, timed]);

  const copyDetail = async () => {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      className="pointer-events-auto relative w-full overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-[0_12px_32px_rgba(14,17,22,0.18)] animate-in fade-in-0 slide-in-from-top-3 duration-300"
    >
      <div className="flex gap-3 py-3.5 pr-1.5 pl-4">
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-white",
            style.badge,
          )}
        >
          <Icon className="size-[18px]" strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1 pt-1">
          <p className="text-[15px] leading-snug font-extrabold">{title}</p>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {description}
            </p>
          )}
          {detail && (
            <button
              type="button"
              onClick={() => void copyDetail()}
              className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-[13px] font-bold transition-colors hover:bg-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {copyState === "copied" ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              {copyState === "copied"
                ? "Copied"
                : copyState === "failed"
                  ? "Couldn't copy"
                  : "Copy details"}
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => onDismiss(id)}
          className="-mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      </div>
      {timed && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-x-0 bottom-0 h-1 origin-left motion-reduce:hidden",
            style.line,
          )}
          style={{
            animation: `porto-toast-timer ${duration}ms linear forwards`,
            animationPlayState: paused ? "paused" : "running",
          }}
        />
      )}
    </div>
  );
};

export const ToasterProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((options: ToastOptions) => {
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;
    const tone = options.tone ?? "info";
    const record: ToastRecord = {
      ...options,
      id,
      tone,
      duration: options.duration ?? DEFAULT_DURATION[tone],
    };
    setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), record]);
    return id;
  }, []);

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-0 z-[60] mx-auto flex w-full max-w-[500px] flex-col gap-2 px-3 pt-3"
      >
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};
