import { processTweetsData } from "@/lib/parse/processTweets";
import { TDateRange, TFileState } from "@/types/render";
import { Tweet } from "@/types/tweets";
import { useEffect, useMemo, useState } from "react";

type AnalysisResult = {
  tweetsFile: File;
  dateRange: TDateRange;
  tweets: Tweet[];
  validTweets: Tweet[];
};

export const useAnalysis = (fileState: TFileState, dateRange: TDateRange) => {
  const [result, setResult] = useState<AnalysisResult>();

  const tweetsFile = useMemo(() => {
    if (!fileState.tweetsLocation) return undefined;
    const file = fileState.fileMap.get(fileState.tweetsLocation);
    if (!file)
      throw new Error(`Tweets file not found at ${fileState.tweetsLocation}`);
    return file;
  }, [fileState]);

  useEffect(() => {
    if (!tweetsFile) return;

    let cancelled = false;
    processTweetsData(tweetsFile, dateRange).then(({ tweets, validTweets }) => {
      if (!cancelled) setResult({ tweetsFile, dateRange, tweets, validTweets });
    });
    return () => {
      cancelled = true;
    };
  }, [tweetsFile, dateRange]);

  // Still analyzing while the latest result doesn't match the current inputs.
  const analysisProgress =
    !!tweetsFile &&
    (result?.tweetsFile !== tweetsFile || result?.dateRange !== dateRange);

  return {
    analysisProgress,
    tweets: result?.tweets,
    validTweets: result?.validTweets,
  };
};
