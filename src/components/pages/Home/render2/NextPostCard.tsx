import { Clock } from "lucide-react";
import { Avatar } from "@/components/transit";
import { SlotInfo } from "@/lib/rateLimit/ImportPacer";
import { Tweet } from "@/types/tweets";
import { displayTweetText, formatTweetDate } from "@/lib/parse/display";

const describeSlot = (
  slot: SlotInfo | null,
): { heading: string; aside: string } => {
  if (!slot) return { heading: "Posting now", aside: "" };
  const date = new Date(slot.until);
  if (slot.reason === "daily") {
    const at = date.toLocaleString([], {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    return { heading: `Paused until ${at}`, aside: "daily limit" };
  }
  if (slot.reason === "hourly") {
    const at = date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    return { heading: `Paused until ${at}`, aside: "hourly limit" };
  }
  const at = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
  return { heading: `Next post at ${at}`, aside: "spacing posts out" };
};

const NextPostCard = ({
  slot,
  tweet,
  handle,
  displayName,
  avatar,
}: {
  slot: SlotInfo | null;
  tweet?: Tweet["tweet"];
  handle: string;
  displayName?: string;
  avatar?: string;
}) => {
  const { heading, aside } = describeSlot(slot);

  return (
    <section
      aria-label="Next post"
      className="flex flex-col gap-2.5 rounded-2xl border px-4 py-3.5"
    >
      <div className="flex items-center gap-2 text-sm">
        <Clock className="size-[18px] shrink-0" aria-hidden="true" />
        <span className="font-extrabold">{heading}</span>
        {aside && (
          <span className="ml-auto text-muted-foreground">{aside}</span>
        )}
      </div>
      {tweet && (
        <div className="flex gap-2.5">
          <Avatar handle={handle} src={avatar} className="size-9" />
          <div className="min-w-0">
            <div className="text-sm">
              <b className="font-bold">
                {displayName ?? (handle.replace(/\.bsky\.social$/, "") || "You")}
              </b>{" "}
              <span className="text-muted-foreground">
                {formatTweetDate(tweet.created_at)}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-3 text-[15px] leading-snug">
              {displayTweetText(tweet.full_text) || "(no text)"}
            </p>
          </div>
        </div>
      )}
      {slot?.reason === "daily" && (
        <p className="text-[13px] text-muted-foreground">
          You can close Porto. To carry on later, import the same archive
          again; tweets already posted are skipped.
        </p>
      )}
    </section>
  );
};

export default NextPostCard;
