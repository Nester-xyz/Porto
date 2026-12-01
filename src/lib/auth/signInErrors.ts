import { ToastOptions } from "@/hooks/useToast";
import { OAuthSetupError } from "./oauth";

/** Turns a sign-in failure into a short, human toast. */
export const describeSignInError = (error: unknown): ToastOptions => {
  if (error instanceof OAuthSetupError) {
    return {
      tone: "error",
      title: "Sign-in isn't set up for this build",
      description: error.summary,
      detail: error.message,
      duration: Infinity,
    };
  }

  const message = error instanceof Error ? error.message : String(error);

  // chrome.identity reports a closed or declined window like this.
  if (/did not approve|cancel|closed by the user|user denied/i.test(message)) {
    return {
      tone: "info",
      title: "Sign-in cancelled",
      description: "The Bluesky window closed before Porto was approved.",
    };
  }
  if (/resolve|unable to find|not found|invalid handle|invalid did/i.test(message)) {
    return {
      tone: "error",
      title: "Couldn't find that account",
      description: "Check the handle's spelling, like you.bsky.social.",
      detail: message,
    };
  }
  if (/failed to fetch|fetch failed|network/i.test(message)) {
    return {
      tone: "error",
      title: "Couldn't reach Bluesky",
      description: "Check your connection and try again.",
      detail: message,
    };
  }
  return {
    tone: "error",
    title: "Couldn't sign in",
    description:
      message.length <= 140
        ? message
        : "Something went wrong talking to Bluesky. Try again in a moment.",
    detail: message,
  };
};
