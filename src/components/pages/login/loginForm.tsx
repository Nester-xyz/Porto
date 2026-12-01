import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PageTitle, RouteList } from "@/components/transit";

interface LoginFormProps {
  onLogin: (identifier: string) => Promise<void>;
  isLoading: boolean;
}

// Sign-in errors are shown as toasts (see Login.tsx), not inline.
const LoginForm = ({ onLogin, isLoading }: LoginFormProps) => {
  const [identifier, setIdentifier] = useState("");
  const trimmed = identifier.trim();

  return (
    <div className="flex flex-1 flex-col gap-7">
      <div className="pt-4">
        <PageTitle title="Move your tweets to Bluesky">
          Porto reads your X archive on this computer and posts the tweets you
          pick, at a pace that keeps your account safe.
        </PageTitle>
      </div>

      <RouteList
        stops={[
          {
            title: "Sign in with Bluesky",
            text: "Approve Porto on Bluesky's own page.",
          },
          {
            title: "Pick your archive",
            text: "The folder you unzipped from X, read on this computer.",
          },
          {
            title: "Import at a safe pace",
            text: "Choose tweets, pause any time, pick up where you left off.",
          },
        ]}
      />

      <form
        className="mt-auto flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (trimmed) void onLogin(trimmed);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="identifier" className="text-sm font-bold">
            Bluesky handle
          </Label>
          <Input
            id="identifier"
            type="text"
            placeholder="you.bsky.social"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            disabled={isLoading}
          />
        </div>

        <Button type="submit" size="lg" disabled={isLoading || !trimmed}>
          {isLoading ? "Connecting…" : "Continue with Bluesky"}
        </Button>

        <p className="text-center text-[13px] text-muted-foreground">
          You'll sign in on Bluesky's own page, then come back here. Porto
          never sees your password.
        </p>
      </form>
    </div>
  );
};

export default LoginForm;
