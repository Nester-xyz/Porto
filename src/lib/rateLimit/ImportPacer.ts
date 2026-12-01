// Paces post creation during long imports.
//
// Bluesky's PDS rate limits (5,000 write points/hour, 35,000/day, 3 points per
// created record) are a hard ceiling, not a safe speed: a brand-new account
// posting ~1,400 times an hour stays under them and still gets flagged and
// suspended as a spam bot. The presets below trade speed for looking like a
// person. Bluesky doesn't publish its automod thresholds, so these numbers are
// deliberately conservative guesses; tune them here.
//
// The write log is kept in localStorage per Bluesky account, so closing the
// Porto window and resuming later still counts the posts made earlier today.

export type PaceId = "careful" | "steady" | "fast";

export interface PacePreset {
  id: PaceId;
  label: string;
  description: string;
  /** Minimum spacing between two posts. */
  minGapMs: number;
  /** Random extra spacing (0..jitterMs) added on top, so posts aren't metronomic. */
  jitterMs: number;
  maxPerHour: number;
  maxPerDay: number;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const PACE_PRESETS: Record<PaceId, PacePreset> = {
  careful: {
    id: "careful",
    label: "Careful",
    description: "Best for new and archive accounts.",
    minGapMs: 30 * SECOND,
    jitterMs: 15 * SECOND,
    maxPerHour: 100,
    maxPerDay: 1_000,
  },
  steady: {
    id: "steady",
    label: "Steady",
    description: "For established accounts that post often.",
    minGapMs: 10 * SECOND,
    jitterMs: 5 * SECOND,
    maxPerHour: 300,
    maxPerDay: 3_000,
  },
  fast: {
    id: "fast",
    label: "Fast",
    description: "Can get new accounts suspended.",
    minGapMs: 2.5 * SECOND,
    jitterMs: 0,
    // Just under Bluesky's hard limits (~1,666 creates/hour, ~11,666/day).
    maxPerHour: 1_500,
    maxPerDay: 10_000,
  },
};

export const DEFAULT_PACE: PaceId = "careful";
const PACE_STORAGE_KEY = "porto:import-pace";

export const isPaceId = (value: unknown): value is PaceId =>
  typeof value === "string" && value in PACE_PRESETS;

export const loadPacePreference = (): PaceId => {
  try {
    const stored = localStorage.getItem(PACE_STORAGE_KEY);
    return isPaceId(stored) ? stored : DEFAULT_PACE;
  } catch {
    return DEFAULT_PACE;
  }
};

export const savePacePreference = (pace: PaceId): void => {
  try {
    localStorage.setItem(PACE_STORAGE_KEY, pace);
  } catch {
    // Non-fatal: the choice just won't be remembered.
  }
};

export type WaitReason = "spacing" | "hourly" | "daily";

export interface SlotInfo {
  /** Epoch ms when the next post may be made. */
  until: number;
  waitMs: number;
  reason: WaitReason | null;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export interface PacerDeps {
  storage?: StorageLike;
  now?: () => number;
  random?: () => number;
}

export class ImportAbortedError extends Error {
  constructor(message = "Import stopped") {
    super(message);
    this.name = "ImportAbortedError";
  }
}

/** Resolves after `ms`, or rejects with ImportAbortedError if `signal` aborts first. */
export const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ImportAbortedError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, Math.max(0, ms));
    const onAbort = () => {
      clearTimeout(timer);
      reject(new ImportAbortedError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const writeLogKey = (did: string) => `porto:write-log:${did}`;

// Long waits are slept in slices so the countdown can refresh, a stop request
// is noticed promptly, and a laptop waking from sleep re-checks the clock.
const MAX_SLEEP_SLICE_MS = 30 * SECOND;

export class ImportPacer {
  readonly preset: PacePreset;
  private readonly did: string;
  private readonly storage: StorageLike;
  private readonly now: () => number;
  private readonly random: () => number;
  private nextGapMs: number;
  // In-memory only: failed attempts create no record, but should still be spaced.
  private lastAttemptAt = 0;

  constructor(did: string, preset: PacePreset, deps: PacerDeps = {}) {
    this.did = did;
    this.preset = preset;
    this.storage = deps.storage ?? localStorage;
    this.now = deps.now ?? Date.now;
    this.random = deps.random ?? Math.random;
    this.nextGapMs = this.pickGap();
  }

  private pickGap(): number {
    return this.preset.minGapMs + Math.floor(this.random() * this.preset.jitterMs);
  }

  /** Timestamps (ascending) of posts made in the last 24 hours. */
  readLog(): number[] {
    const cutoff = this.now() - DAY;
    try {
      const raw = this.storage.getItem(writeLogKey(this.did));
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((t): t is number => typeof t === "number" && t > cutoff)
        .sort((a, b) => a - b);
    } catch {
      return [];
    }
  }

  recordWrite(): void {
    const log = this.readLog();
    log.push(this.now());
    try {
      this.storage.setItem(writeLogKey(this.did), JSON.stringify(log));
    } catch (error) {
      console.warn("Unable to persist write log:", error);
    }
    this.recordAttempt();
  }

  /** A post attempt that the server rejected: no record, but keep the spacing. */
  recordAttempt(): void {
    this.lastAttemptAt = this.now();
    this.nextGapMs = this.pickGap();
  }

  countSince(windowMs: number): number {
    const cutoff = this.now() - windowMs;
    return this.readLog().filter((t) => t > cutoff).length;
  }

  nextSlot(): SlotInfo {
    const now = this.now();
    const log = this.readLog();
    const candidates: Array<{ at: number; reason: WaitReason }> = [];

    const lastActivity = Math.max(log[log.length - 1] ?? 0, this.lastAttemptAt);
    if (lastActivity > 0) {
      candidates.push({ at: lastActivity + this.nextGapMs, reason: "spacing" });
    }

    // Sliding windows: once a window is full, wait until enough of its oldest
    // entries age out to make room for one more post.
    const windowSlot = (windowMs: number, max: number, reason: WaitReason) => {
      const inWindow = log.filter((t) => t > now - windowMs);
      if (inWindow.length >= max) {
        candidates.push({
          at: inWindow[inWindow.length - max] + windowMs,
          reason,
        });
      }
    };
    windowSlot(HOUR, this.preset.maxPerHour, "hourly");
    windowSlot(DAY, this.preset.maxPerDay, "daily");

    let until = now;
    let reason: WaitReason | null = null;
    for (const candidate of candidates) {
      if (candidate.at > until) {
        until = candidate.at;
        reason = candidate.reason;
      }
    }
    return { until, waitMs: until - now, reason };
  }

  /** Blocks until the next post is allowed. Calls onWait whenever it has to wait. */
  async waitForSlot(
    signal?: AbortSignal,
    onWait?: (slot: SlotInfo) => void,
  ): Promise<void> {
    for (;;) {
      if (signal?.aborted) throw new ImportAbortedError();
      const slot = this.nextSlot();
      if (slot.waitMs <= 0) return;
      onWait?.(slot);
      await sleep(Math.min(slot.waitMs, MAX_SLEEP_SLICE_MS), signal);
    }
  }
}

/** Rough wall-clock estimate for creating `posts` records at this pace. */
export const estimateDurationMs = (posts: number, preset: PacePreset): number => {
  if (posts <= 0) return 0;
  const avgGapMs = preset.minGapMs + preset.jitterMs / 2;
  const perHour = Math.min(preset.maxPerHour, HOUR / Math.max(avgGapMs, 1));
  const fullDays = Math.floor((posts - 1) / preset.maxPerDay);
  const remainder = posts - fullDays * preset.maxPerDay;
  return fullDays * DAY + (remainder / perHour) * HOUR;
};

export const formatDuration = (ms: number): string => {
  if (ms < MINUTE) return "under a minute";
  if (ms < HOUR) return `about ${Math.round(ms / MINUTE)} min`;
  if (ms < DAY) {
    const hours = Math.round((ms / HOUR) * 10) / 10;
    return `about ${hours} hour${hours === 1 ? "" : "s"}`;
  }
  const days = Math.round((ms / DAY) * 10) / 10;
  return `about ${days} day${days === 1 ? "" : "s"}`;
};
