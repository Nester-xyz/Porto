import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar28 } from "@/components/DateRangePicker";
import { Render1Props, TDateRange } from "@/types/render";
import { initialFileState, intialDate } from "@/lib/constant";
import FileUpload from "./fileUpload";
import { useFileUpload } from "@/hooks/useFileUpload";
import { useAnalysis } from "@/hooks/useAnalysis";
import { inspectArchive } from "@/lib/parse/archive";
import { PageTitle, RouteStepper } from "@/components/transit";
import { cn } from "@/lib/utils";

const RenderStep1: React.FC<Render1Props> = ({
  onAnalysisComplete,
  setCurrentStep,
}) => {
  const [dateRange, setDateRange] = useState<TDateRange>(intialDate);
  const { fileState, onFilesChange, targetFileFound } =
    useFileUpload(initialFileState);
  const { analysisProgress, tweets, validTweets } = useAnalysis(
    fileState,
    dateRange,
  );

  const files = useMemo(() => fileState.files ?? [], [fileState.files]);
  const archive = useMemo(() => inspectArchive(files), [files]);

  const total = tweets?.length ?? 0;
  const valid = validTweets?.length ?? 0;
  const ready =
    targetFileFound && archive.hasAccount && !analysisProgress && valid > 0;

  const continueLabel = analysisProgress
    ? "Reading your archive…"
    : targetFileFound && tweets && valid === 0
      ? "No tweets in these dates"
      : "Choose tweets";

  const goToSelection = () => {
    onAnalysisComplete({
      fileMap: fileState.fileMap,
      dateRange,
      totalTweets: total,
      validTweets: valid,
      tweetsLocation: fileState.tweetsLocation!,
      mediaLocation: fileState.mediaLocation!,
      validTweetsData: validTweets ?? [],
      selectedTweetIds: validTweets ? validTweets.map((t) => t.tweet.id) : [],
    });
    setCurrentStep(2);
  };

  return (
    <div className="flex flex-1 flex-col gap-5">
      <RouteStepper current="archive" />

      <PageTitle title="Bring your X archive">
        Pick the folder you unzipped from X.
      </PageTitle>

      <FileUpload
        files={files}
        archive={archive}
        tweetCount={tweets?.length}
        onFilesChange={onFilesChange}
      />

      {targetFileFound && tweets && (
        <section
          aria-label="Tweets that can move"
          aria-busy={analysisProgress}
          className={cn(
            "flex flex-col gap-2 transition-opacity",
            analysisProgress && "opacity-60",
          )}
        >
          <div className="text-2xl font-extrabold tracking-[-0.02em]">
            {valid.toLocaleString()}{" "}
            <span className="text-[15px] font-semibold tracking-normal text-muted-foreground">
              of {total.toLocaleString()} tweets can move
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-track">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500"
              style={{ width: `${total ? (valid / total) * 100 : 0}%` }}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Retweets, quotes and replies to other people stay behind.
          </p>
        </section>
      )}

      <Calendar28 initialDate={dateRange} onDateChange={setDateRange} />

      <div className="mt-auto flex flex-col gap-2 pt-2">
        <Button size="lg" onClick={goToSelection} disabled={!ready}>
          {continueLabel}
        </Button>
        <p className="text-center text-[13px] text-muted-foreground">
          Read on this computer. Nothing is posted until you start.
        </p>
      </div>
    </div>
  );
};

export default RenderStep1;
