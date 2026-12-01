import { Dispatch, SetStateAction } from "react";
import { RateLimitedAgent } from "../lib/rateLimit/RateLimitedAgent";

/** The signed-in Bluesky account as shown in the UI. */
export interface AccountProfile {
  handle: string;
  displayName?: string;
  avatar?: string;
}

export interface LogInContextType {
  loggedIn: boolean;
  isLoading: boolean;
  setLoggedIn: Dispatch<SetStateAction<boolean>>;
  signIn: (identifier: string) => Promise<void>;
  signOut: () => Promise<void>;
  agent: RateLimitedAgent | null;
  profile: AccountProfile | null;
}
