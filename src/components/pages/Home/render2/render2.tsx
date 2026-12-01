import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { AlertTriangle, Info, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Render2Props } from "@/types/render";
import { useUpload } from "@/hooks/useUpload";
import { useLogInContext } from "@/hooks/useLogInContext";
import { Tweet } from "@/types/tweets";
import {
  PACE_PRESETS,
  PaceId,
  estimateDurationMs,
  formatDuration,
  loadPacePreference,
  savePacePreference,
} from "@/lib/rateLimit/ImportPacer";
import { formatCount } from "@/lib/parse/display";
import { PageTitle, RouteProgress, RouteStepper } from "@/components/transit";
import VideoListDialog from "@/components/VideoListDialog";
import { cn } from "@/lib/utils";
import PacePicker from "./PacePicker";
import TweetPicker from "./TweetPicker";
import NextPostCard from "./NextPostCard";

// Prefer the ids already chosen by the user; otherwise select every valid tweet.
const getInitialSelection = (
  validTweetsData: Tweet[] | undefined,
  selectedTweetIds: string[] | undefined,
): string[] | null => {
  if (selectedTweetIds && selectedTweetIds.length > 0) return selectedTweetIds;
  if (validTweetsData) return validTweetsData.map((t) => t.tweet.id);
  return null;
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const Notice = ({
  tone,
  children,
}: {
  tone: "info" | "warn";
  children: React.ReactNode;
}) => {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <div
      role={tone === "warn" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-2xl px-4 py-3 text-sm",
        tone === "warn"
          ? "bg-warn text-warn-text"
          : "bg-tint text-tint-foreground",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};

const ProgressBlock = ({
  posted,
  toGo,
  value,
}: {
  posted: number;
  toGo: number;
  value: number;
}) => (
  <section aria-label="Import progress" className="flex flex-col gap-2.5">
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[28px] font-extrabold tracking-[-0.02em]">
        {formatCount(posted)}{" "}
        <span className="text-[15px] font-semibold tracking-normal text-muted-foreground">
          posted
        </span>
      </span>
      <span className="text-[15px] font-semibold text-muted-foreground">
        {formatCount(toGo)} to go
      </span>
    </div>
    <RouteProgress value={value} label="Import progress" />
  </section>
);

const RenderStep2: React.FC<Render2Props> = ({
  setCurrentStep,
  shareableData,
  setShareableData,
}) => {
  const { validTweets, validTweetsData, selectedTweetIds } = shareableData;
  const tweets = useMemo(() => validTweetsData ?? [], [validTweetsData]);

  const [selectedIds, setSelectedIds] = useState<string[]>(
    () => getInitialSelection(validTweetsData, selectedTweetIds) ?? [],
  );
  const [selectionSource, setSelectionSource] = useState({
    validTweetsData,
    selectedTweetIds,
  });
  // Reset the selection when the incoming tweets or ids change.
  if (
    selectionSource.validTweetsData !== validTweetsData ||
    selectionSource.selectedTweetIds !== selectedTweetIds
  ) {
    setSelectionSource({ validTweetsData, selectedTweetIds });
    const nextSelection = getInitialSelection(validTweetsData, selectedTweetIds);
    if (nextSelection) setSelectedIds(nextSelection);
  }

  const [isEmailConfirmed] = useState(
    () => localStorage.getItem("emailConfirmed") === "true",
  );
  const { profile } = useLogInContext();
  const handle = profile?.handle ?? localStorage.getItem("handle") ?? "";
  const [pace, setPace] = useState<PaceId>(loadPacePreference);
  const preset = PACE_PRESETS[pace];

  const tweetsWithVideos = useMemo(
    () =>
      tweets
        .filter((t) => t.tweet.extended_entities?.media?.[0]?.type === "video")
        .map((t) => t.tweet),
    [tweets],
  );

  const {
    isProcessing,
    progress,
    tweet_to_bsky,
    stopImport,
    stopInfo,
    pacingStatus,
    postsLast24h,
    skippedVideos,
    currentTweetId,
    importedCount,
    skippedExistingCount,
    processedCount,
    totalCount,
  } = useUpload({ shareableData });

  // Reads the latest values without re-running when they change.
  const onImportFinished = useEffectEvent(() => {
    if (selectedIds.length === 0) return;
    setShareableData({
      ...shareableData,
      selectedTweetIds: selectedIds,
      skippedVideos,
      importResult: {
        imported: importedCount,
        alreadyImported: skippedExistingCount,
      },
    });
    setCurrentStep(3);
  });

  useEffect(() => {
    if (!isProcessing && progress === 100) onImportFinished();
  }, [isProcessing, progress]);

  const changePace = (next: PaceId) => {
    setPace(next);
    savePacePreference(next);
  };

  const startImport = () => tweet_to_bsky(selectedIds, pace);

  const currentTweet = useMemo(
    () => tweets.find((t) => t.tweet.id === currentTweetId)?.tweet,
    [tweets, currentTweetId],
  );

  const remaining = Math.max(totalCount - processedCount, 0);
  const todayLabel = `${formatCount(postsLast24h)} of ${formatCount(
    preset.maxPerDay,
  )} posts today`;

  if (isProcessing) {
    return (
      <div className="flex flex-1 flex-col gap-5">
        <RouteStepper current="import" />
        <PageTitle title={`Importing ${formatCount(totalCount)} tweets`}>
          {remaining > 0
            ? `${capitalize(
                formatDuration(estimateDurationMs(remaining, preset)),
              )} left at the ${preset.label} pace.`
            : "Finishing up."}
        </PageTitle>
        <div className="flex flex-col gap-2">
          <ProgressBlock posted={importedCount} toGo={remaining} value={progress} />
          {skippedExistingCount > 0 && (
            <p className="text-sm text-muted-foreground">
              {formatCount(skippedExistingCount)} already on Bluesky, skipped.
            </p>
          )}
        </div>
        <PacePicker
          pace={pace}
          disabled
          aside={todayLabel}
          note="Pause to change the pace."
        />
        <NextPostCard
          slot={pacingStatus}
          tweet={currentTweet}
          handle={handle}
          displayName={profile?.displayName}
          avatar={profile?.avatar}
        />
        <div className="mt-auto flex flex-col gap-2 pt-2">
          <Button variant="outline" size="lg" onClick={stopImport}>
            <Pause aria-hidden="true" />
            Pause import
          </Button>
          <p className="text-center text-[13px] text-muted-foreground">
            Progress is saved after every post. If you close Porto, import the
            same archive again to carry on.
          </p>
        </div>
      </div>
    );
  }

  if (stopInfo) {
    return (
      <div className="flex flex-1 flex-col gap-5">
        <RouteStepper current="import" />
        <PageTitle
          title={stopInfo.kind === "paused" ? "Import paused" : "Import stopped"}
        >
          {formatCount(importedCount)} posted this run
          {skippedExistingCount > 0
            ? `, ${formatCount(skippedExistingCount)} already on Bluesky`
            : ""}
          .
        </PageTitle>
        <ProgressBlock posted={importedCount} toGo={remaining} value={progress} />
        <Notice tone={stopInfo.kind === "paused" ? "info" : "warn"}>
          {stopInfo.message}
        </Notice>
        <PacePicker pace={pace} onChange={changePace} aside={todayLabel} />
        <div className="mt-auto grid grid-cols-[auto_minmax(0,1fr)] gap-3 pt-2">
          <Button variant="outline" size="lg" onClick={() => setCurrentStep(1)}>
            Back
          </Button>
          <Button size="lg" onClick={startImport}>
            Resume import
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <RouteStepper current="choose" />
      <PageTitle title="Choose tweets">
        {formatCount(validTweets)} tweets can move. Untick any you'd rather
        leave behind.
      </PageTitle>

      {!isEmailConfirmed && tweetsWithVideos.length > 0 && (
        <Notice tone="warn">
          <div className="flex items-start justify-between gap-3">
            <p>
              Your Bluesky email isn't verified, so{" "}
              {formatCount(tweetsWithVideos.length)}{" "}
              {tweetsWithVideos.length === 1 ? "video" : "videos"} won't upload.
              Those tweets still import as text.
            </p>
            <VideoListDialog
              tweets={tweetsWithVideos}
              description="Verify your email in Bluesky's settings before importing to bring these videos along."
              className="text-warn-text"
            />
          </div>
        </Notice>
      )}

      <TweetPicker
        tweets={tweets}
        selectedIds={selectedIds}
        setSelectedIds={setSelectedIds}
      />

      <PacePicker
        pace={pace}
        onChange={changePace}
        note={
          selectedIds.length > 0
            ? `${formatCount(selectedIds.length)} tweets will take ${formatDuration(
                estimateDurationMs(selectedIds.length, preset),
              )}, less if some are already on Bluesky.`
            : undefined
        }
      />

      <div className="mt-auto grid grid-cols-[auto_minmax(0,1fr)] gap-3 pt-2">
        <Button variant="outline" size="lg" onClick={() => setCurrentStep(1)}>
          Back
        </Button>
        <Button
          size="lg"
          onClick={startImport}
          disabled={selectedIds.length === 0}
        >
          Start import
        </Button>
      </div>
    </div>
  );
};

export default RenderStep2;
