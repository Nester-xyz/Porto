import React from "react";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBlueskyProfileUrl } from "@/lib/constant";
import { Render3Props } from "@/types/render";
import { formatCount } from "@/lib/parse/display";
import { PageTitle, RouteArrived } from "@/components/transit";
import VideoListDialog from "@/components/VideoListDialog";

const SummaryRow = ({
  label,
  detail,
  value,
  strong = false,
  children,
}: {
  label: string;
  detail?: string;
  value: number;
  strong?: boolean;
  children?: React.ReactNode;
}) => (
  <div className="flex items-baseline justify-between gap-4 border-b py-3">
    <dt className="min-w-0 font-bold">
      {label}
      {detail && (
        <span className="block text-sm font-medium text-muted-foreground">
          {detail}
        </span>
      )}
      {children}
    </dt>
    <dd
      className={
        strong
          ? "m-0 text-[22px] font-extrabold whitespace-nowrap"
          : "m-0 text-xl font-bold whitespace-nowrap"
      }
    >
      {formatCount(value)}
    </dd>
  </div>
);

const RenderStep3: React.FC<Render3Props> = ({
  shareableData,
  setCurrentStep,
}) => {
  const {
    totalTweets,
    validTweets,
    selectedTweetIds,
    skippedVideos = [],
    importResult,
  } = shareableData;

  const imported = importResult?.imported ?? selectedTweetIds.length;
  const alreadyImported = importResult?.alreadyImported ?? 0;
  const leftBehind = Math.max(totalTweets - validTweets, 0);
  const notSelected = Math.max(validTweets - selectedTweetIds.length, 0);

  const title =
    imported > 0
      ? `${formatCount(imported)} ${imported === 1 ? "tweet is" : "tweets are"} on Bluesky`
      : alreadyImported > 0
        ? "Everything was already on Bluesky"
        : "No new tweets to import";

  return (
    <div className="flex flex-1 flex-col gap-6">
      <RouteArrived />

      <PageTitle title={title}>
        {imported > 0
          ? "Each post carries the date it was first tweeted."
          : undefined}
      </PageTitle>

      <dl className="m-0 flex flex-col border-t">
        <SummaryRow label="Imported" value={imported} strong />
        {alreadyImported > 0 && (
          <SummaryRow
            label="Already on Bluesky"
            detail="Posted in an earlier run, so skipped"
            value={alreadyImported}
          />
        )}
        {notSelected > 0 && (
          <SummaryRow
            label="Not selected"
            detail="Tweets you unticked"
            value={notSelected}
          />
        )}
        <SummaryRow
          label="Left behind"
          detail="Retweets, quotes, replies to others and tweets outside your dates"
          value={leftBehind}
        />
        {skippedVideos.length > 0 && (
          <SummaryRow
            label="Videos not uploaded"
            detail="Usually because your Bluesky email isn't verified."
            value={skippedVideos.length}
          >
            <VideoListDialog
              tweets={skippedVideos}
              description="These tweets' videos weren't uploaded to Bluesky."
              className="mt-1 text-sm text-link"
            />
          </SummaryRow>
        )}
      </dl>

      <div className="mt-auto flex flex-col gap-2.5 pt-2">
        <Button asChild size="lg">
          <a href={getBlueskyProfileUrl()} target="_blank" rel="noreferrer">
            Open my profile
            <ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
        <Button variant="outline" size="lg" onClick={() => setCurrentStep(1)}>
          Import another archive
        </Button>
      </div>
    </div>
  );
};

export default RenderStep3;
