import {
  TokenInvalidError,
  TokenRefreshError,
  TokenRevokedError,
} from "@atproto/oauth-client-browser";

type XrpcLikeError = {
  status?: number;
  error?: string;
  message?: string;
  headers?: Record<string, string | undefined>;
};

export const asXrpcLikeError = (error: unknown): XrpcLikeError =>
  typeof error === "object" && error !== null ? (error as XrpcLikeError) : {};

// XRPC error names a PDS returns once the account can no longer write:
// moderation takedowns/suspensions, deactivation, or a dead session.
const ACCOUNT_BLOCKED_ERRORS = new Set([
  "AccountTakedown",
  "AccountDeactivated",
  "AccountSuspended",
  "RepoTakendown",
  "RepoDeactivated",
  "RepoSuspended",
  "InvalidToken",
  "ExpiredToken",
  "AuthMissing",
  "AuthenticationRequired",
]);

/**
 * True when retrying, or moving on to the next tweet, cannot succeed: the
 * account was suspended/taken down/deactivated or the login is gone. Hammering
 * a suspended account with thousands more writes only makes things worse.
 */
export const isAccountBlockedError = (error: unknown): boolean => {
  if (
    error instanceof TokenRefreshError ||
    error instanceof TokenRevokedError ||
    error instanceof TokenInvalidError
  ) {
    return true;
  }
  const { status, error: name } = asXrpcLikeError(error);
  if (name && ACCOUNT_BLOCKED_ERRORS.has(name)) return true;
  return status === 401;
};

export const isNetworkError = (error: unknown): boolean => {
  const message = asXrpcLikeError(error).message ?? "";
  // Node: "fetch failed"; Chromium: "Failed to fetch"; Firefox: "NetworkError ...".
  return /fetch failed|failed to fetch|networkerror|network request failed/i.test(
    message,
  );
};

export const describeAccountBlockedError = (error: unknown): string => {
  const { error: name, message } = asXrpcLikeError(error);
  if (name === "AccountTakedown" || name === "RepoTakendown") {
    return "Bluesky has taken down or suspended this account.";
  }
  if (name === "AccountSuspended" || name === "RepoSuspended") {
    return "Bluesky has suspended this account.";
  }
  if (name === "AccountDeactivated" || name === "RepoDeactivated") {
    return "This Bluesky account is deactivated.";
  }
  return `Bluesky rejected the session (${name ?? message ?? "unauthorized"}). Please sign in again.`;
};
