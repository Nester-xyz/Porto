import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tweet } from "@/types/tweets";
import { displayTweetText, formatTweetDate } from "@/lib/parse/display";
import { cn } from "@/lib/utils";

const VideoListDialog = ({
  tweets,
  description,
  className,
}: {
  tweets: Tweet["tweet"][];
  description: string;
  className?: string;
}) => (
  <Dialog>
    <DialogTrigger asChild>
      <Button variant="link" className={cn("h-auto shrink-0 font-bold", className)}>
        See which
      </Button>
    </DialogTrigger>
    <DialogContent>
      <DialogHeader className="pr-10 text-left">
        <DialogTitle className="text-xl font-extrabold">
          Tweets with videos
        </DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <ul className="max-h-80 overflow-y-auto rounded-xl border">
        {tweets.map((tweet) => (
          <li key={tweet.id} className="border-b px-4 py-2.5 last:border-b-0">
            <span className="line-clamp-3 text-[15px] leading-snug">
              {displayTweetText(tweet.full_text) || "(no text)"}
            </span>
            <span className="block text-[13px] text-muted-foreground">
              {formatTweetDate(tweet.created_at)}
            </span>
          </li>
        ))}
      </ul>
    </DialogContent>
  </Dialog>
);

export default VideoListDialog;
