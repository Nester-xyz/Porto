import { ChevronDown, LogOut, Moon, Sun } from "lucide-react";
import { useLogInContext } from "@/hooks/useLogInContext";
import { useTheme } from "@/hooks/useTheme";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Avatar, PortoMark } from "@/components/transit";

const shortHandle = (handle: string) => handle.replace(/\.bsky\.social$/, "");

const AppHeader = () => {
  const { loggedIn, signOut, profile } = useLogInContext();
  const { dark, toggle } = useTheme();
  const handle = loggedIn
    ? (profile?.handle ?? localStorage.getItem("handle") ?? "")
    : "";

  return (
    <header className="flex h-11 items-center justify-between">
      <div className="flex items-center gap-2.5">
        <PortoMark />
        <span className="text-xl font-extrabold tracking-[-0.02em]">Porto</span>
      </div>

      {loggedIn ? (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Account menu for ${handle || "your account"}`}
              className="flex h-11 max-w-[220px] items-center gap-2 rounded-full border bg-background pl-1.5 pr-3 text-sm font-semibold transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Avatar handle={handle} src={profile?.avatar} />
              <span className="truncate">{shortHandle(handle) || "Account"}</span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-2">
            <div className="flex items-center gap-3 px-3 py-2">
              <Avatar
                handle={handle}
                src={profile?.avatar}
                className="size-10 text-sm"
              />
              <div className="min-w-0">
                <div className="truncate font-bold">
                  {profile?.displayName ?? shortHandle(handle)}
                </div>
                <div className="text-[13px] break-all text-muted-foreground">
                  @{handle}
                </div>
              </div>
            </div>
            <div className="my-1 h-px bg-border" />
            <label
              htmlFor="theme-switch"
              className="flex h-11 cursor-pointer items-center justify-between rounded-xl px-3 text-[15px] font-semibold hover:bg-secondary"
            >
              <span className="flex items-center gap-2">
                <Moon className="size-4" aria-hidden="true" />
                Dark mode
              </span>
              <Switch id="theme-switch" checked={dark} onCheckedChange={toggle} />
            </label>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-danger-text hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          </PopoverContent>
        </Popover>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
      )}
    </header>
  );
};

export default AppHeader;
