import { useRef, useState } from "react";
import { useLogInContext } from "./useLogInContext";
import { shareableData } from "@/types/render";
import { cleanTweetText, isPostValid, isQuote } from "@/lib/parse/parse";
import { TMedia, TEmbeddedImage, Tweet, VideoVariant } from "@/types/tweets";
import { processTweetsData } from "@/lib/parse/processTweets";
import {
  getMergeEmbed,
  fetchEmbedUrlCard,
  getEmbeddedUrlAndRecord,
  getErrorMessage,
  ExternalEmbed,
  RecordEmbed,
} from "@/components/utils";
import { AtpAgent, AppBskyVideoDefs, BlobRef, RichText } from "@atproto/api";
import { RateLimitedAgent } from "@/lib/rateLimit/RateLimitedAgent";
import {
  DAY,
  ImportAbortedError,
  ImportPacer,
  PACE_PRESETS,
  PaceId,
  SlotInfo,
  sleep,
} from "@/lib/rateLimit/ImportPacer";
import {
  describeAccountBlockedError,
  isAccountBlockedError,
} from "@/lib/rateLimit/errors";

export const filePassableType = (fileType: string = ""): string => {
  if (fileType === "png") return "image/png";
  if (fileType === "jpg") return "image/jpeg";
  return "";
};

const MAX_POST_GRAPHEMES = 300;

type ImportedPostRef = { uri: string; cid: string };
type ImportCheckpoint = Record<string, ImportedPostRef>;
type ReplyRefs = { root: ImportedPostRef; parent: ImportedPostRef };
type PostRecord = Parameters<RateLimitedAgent["post"]>[0];

type ImportRun = {
  pacer: ImportPacer;
  signal: AbortSignal;
};

/** Why a run ended early: the user paused it, or Porto had to stop. */
export type StopInfo = {
  kind: "paused" | "stopped";
  message: string;
};

// Stop when this many tweets in a row fail to post. Something is wrong with
// the account or the connection, and blindly continuing looks like a bot.
const MAX_CONSECUTIVE_POST_FAILURES = 5;
const VIDEO_JOB_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_RECONCILE_PAGES = 200;

// The checkpoint is per Bluesky account *and* X archive: the same archive can
// be imported into a second account without everything being skipped.
const getImportCheckpointKey = (did: string, xHandle: string): string =>
  `porto:import-checkpoint:${did}:${xHandle || "unknown"}`;

// Versions up to 1.2.12 keyed the checkpoint by X handle only.
const getLegacyImportCheckpointKey = (xHandle: string): string =>
  `porto:import-checkpoint:${xHandle || "unknown"}`;

const parseCheckpoint = (raw: string | null): ImportCheckpoint => {
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") return {};
  return Object.fromEntries(
    Object.entries(parsed as Record<string, unknown>).filter(
      (entry): entry is [string, ImportedPostRef] => {
        const ref = entry[1] as Partial<ImportedPostRef> | null;
        return typeof ref?.uri === "string" && typeof ref?.cid === "string";
      },
    ),
  );
};

const loadImportCheckpoint = (
  did: string,
  xHandle: string,
): ImportCheckpoint => {
  try {
    const current = localStorage.getItem(getImportCheckpointKey(did, xHandle));
    if (current) return parseCheckpoint(current);

    // Migrate a legacy checkpoint, keeping only posts made to this account.
    const legacy = parseCheckpoint(
      localStorage.getItem(getLegacyImportCheckpointKey(xHandle)),
    );
    const ownPrefix = `at://${did}/`;
    return Object.fromEntries(
      Object.entries(legacy).filter(([, ref]) => ref.uri.startsWith(ownPrefix)),
    );
  } catch (error) {
    console.warn("Unable to read import checkpoint; starting fresh.", error);
    return {};
  }
};

const saveImportCheckpoint = (
  did: string,
  xHandle: string,
  checkpoint: ImportCheckpoint,
): void => {
  try {
    localStorage.setItem(
      getImportCheckpointKey(did, xHandle),
      JSON.stringify(checkpoint),
    );
  } catch (error) {
    console.warn("Unable to save import checkpoint:", error);
  }
};

/**
 * Drops checkpoint entries whose Bluesky post no longer exists (deleted by the
 * user, or lost around a suspension), so those tweets get imported again
 * instead of silently skipped, and replies don't attach to deleted parents.
 */
const reconcileCheckpoint = async (
  agent: RateLimitedAgent,
  checkpoint: ImportCheckpoint,
): Promise<ImportCheckpoint> => {
  const wanted = new Set(Object.values(checkpoint).map((ref) => ref.uri));
  if (wanted.size === 0) return checkpoint;

  const found = new Set<string>();
  let cursor: string | undefined;
  for (let page = 0; page < MAX_RECONCILE_PAGES; page++) {
    const { data } = await agent.call(() =>
      agent.com.atproto.repo.listRecords({
        repo: agent.did,
        collection: "app.bsky.feed.post",
        limit: 100,
        cursor,
      }),
    );
    for (const record of data.records) {
      if (wanted.has(record.uri)) found.add(record.uri);
    }
    cursor = data.cursor;
    if (!cursor || data.records.length === 0 || found.size === wanted.size) {
      // Scanned the whole repo (or found everything): anything missing is gone.
      return Object.fromEntries(
        Object.entries(checkpoint).filter(([, ref]) => found.has(ref.uri)),
      );
    }
  }
  // Repo too large to scan fully: keep unverified entries rather than risk
  // posting duplicates.
  return checkpoint;
};

const countGraphemes = (text: string): number => {
  if (!("Segmenter" in Intl)) return Array.from(text).length;
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return Array.from(segmenter.segment(text)).length;
};

const splitHardByGraphemes = (text: string, maxGraphemes: number): string[] => {
  if (text.length === 0) return [""];
  if (!("Segmenter" in Intl)) {
    const chunks: string[] = [];
    for (let i = 0; i < text.length; i += maxGraphemes) {
      chunks.push(text.slice(i, i + maxGraphemes));
    }
    return chunks.length ? chunks : [text];
  }

  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const chunks: string[] = [];
  let current = "";
  let count = 0;

  for (const part of segmenter.segment(text)) {
    const seg = part.segment;
    if (count + 1 > maxGraphemes) {
      chunks.push(current);
      current = seg;
      count = 1;
      continue;
    }
    current += seg;
    count++;
  }

  if (current.length > 0) chunks.push(current);
  return chunks.length ? chunks : [text];
};

// Prefer splitting at word boundaries so continuation threads are readable.
const splitByWords = (text: string, maxGraphemes: number): string[] => {
  const normalized = text.trim();
  if (normalized.length === 0) return [""];
  if (countGraphemes(normalized) <= maxGraphemes) return [normalized];

  const tokens = normalized.match(/\S+\s*/g) ?? [normalized];
  const chunks: string[] = [];
  let current = "";
  let currentCount = 0;

  for (const rawToken of tokens) {
    const token = current.length === 0 ? rawToken.trimStart() : rawToken;
    const tokenCount = countGraphemes(token);

    if (tokenCount > maxGraphemes) {
      if (current.trim().length > 0) {
        chunks.push(current.trimEnd());
        current = "";
        currentCount = 0;
      }
      const hardChunks = splitHardByGraphemes(token.trim(), maxGraphemes);
      chunks.push(...hardChunks.map((c) => c.trimEnd()).filter(Boolean));
      continue;
    }

    if (currentCount + tokenCount <= maxGraphemes) {
      current += token;
      currentCount += tokenCount;
      continue;
    }

    if (current.trim().length > 0) chunks.push(current.trimEnd());
    current = token.trimStart();
    currentCount = countGraphemes(current);
  }

  if (current.trim().length > 0) chunks.push(current.trimEnd());

  return chunks.length ? chunks : [normalized];
};

const cannotPost = (
  singleTweet: Tweet["tweet"],
  tweetsArray: Tweet[],
): boolean => !isPostValid(singleTweet) || isQuote(tweetsArray, singleTweet.id);

export const useUpload = ({
  shareableData,
}: {
  shareableData: shareableData;
}) => {
  const { agent } = useLogInContext();
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [skippedVideos, setSkippedVideos] = useState<Tweet["tweet"][]>([]);
  const [currentTweetId, setCurrentTweetId] = useState<string | null>(null);
  const [importedCount, setImportedCount] = useState(0);
  const [skippedExistingCount, setSkippedExistingCount] = useState(0);
  const [pacingStatus, setPacingStatus] = useState<SlotInfo | null>(null);
  const [postsLast24h, setPostsLast24h] = useState(0);
  const [stopInfo, setStopInfo] = useState<StopInfo | null>(null);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { fileMap, dateRange, mediaLocation, tweetsLocation } = shareableData;

  const stopImport = () => abortControllerRef.current?.abort();

  const addSkippedVideo = (tweet: Tweet["tweet"]) =>
    setSkippedVideos((prev) =>
      prev.some((t) => t.id === tweet.id) ? prev : [...prev, tweet],
    );

  const processMedia = async (
    media: TMedia,
    tweetId: string,
  ): Promise<TEmbeddedImage | null> => {
    if (media.type !== "photo") {
      return null;
    }

    const fileType = media.media_url.split(".").pop();
    const mimeType = filePassableType(fileType);
    if (!mimeType) return null;

    const mediaFilename = `${mediaLocation}/${tweetId}-${media.media_url.split("/").pop()}`;
    const imageFile = fileMap.get(mediaFilename);

    if (!imageFile) return null;

    const imageBuffer = await imageFile.arrayBuffer();
    const uint8Array = new Uint8Array(imageBuffer);

    const blobRecord = await agent?.uploadBlob(uint8Array, {
      encoding: mimeType,
    });
    return {
      alt: "",
      image: {
        $type: "blob",
        ref: blobRecord?.data.blob.ref,
        mimeType: blobRecord?.data.blob.mimeType,
        size: blobRecord?.data.blob.size,
      },
    };
  };

  const postSingleRecord = async ({
    text,
    createdAt,
    embeddedImage,
    embeddedVideo,
    embeddedRecord,
    externalEmbed,
    replyTo,
    run,
  }: {
    text: string;
    createdAt: string;
    embeddedImage: TEmbeddedImage[];
    embeddedVideo: BlobRef | null | undefined;
    embeddedRecord: RecordEmbed | null;
    externalEmbed: ExternalEmbed | null;
    replyTo: ReplyRefs | null;
    run: ImportRun;
  }): Promise<{ uri: string; cid: string } | null> => {
    if (!agent) return null;

    const rt = new RichText({ text });
    await rt.detectFacets(agent!.agent);

    const postRecord: PostRecord = {
      $type: "app.bsky.feed.post",
      text: rt.text,
      facets: rt.facets,
      createdAt,
    };

    const embed = getMergeEmbed(embeddedImage, embeddedVideo, embeddedRecord);
    if (embed && Object.keys(embed).length > 0) {
      postRecord.embed = embed as PostRecord["embed"];
    } else if (externalEmbed) {
      postRecord.embed = externalEmbed;
    }

    if (replyTo && Object.keys(replyTo).length > 0) {
      postRecord.reply = replyTo;
    }

    await run.pacer.waitForSlot(run.signal, setPacingStatus);
    setPacingStatus(null);
    try {
      const recordData = await agent.post(postRecord);
      run.pacer.recordWrite();
      setPostsLast24h(run.pacer.countSince(DAY));
      return { uri: recordData.uri, cid: recordData.cid };
    } catch (error) {
      run.pacer.recordAttempt();
      // A suspended/taken-down account or dead session: stop the whole import.
      if (isAccountBlockedError(error)) throw error;
      console.warn("Bluesky rejected a post:", getErrorMessage(error));
      return null;
    }
  };

  const createPostRecord = async (
    tweet: Tweet["tweet"],
    embeddedImage: TEmbeddedImage[],
    embeddedVideo: BlobRef | null | undefined,
    embeddedRecord: RecordEmbed | null,
    externalEmbed: ExternalEmbed | null,
    replyTo: ReplyRefs | null,
    validTweets: Tweet[],
    index: number,
    run: ImportRun,
    onRootPosted: (ref: ImportedPostRef) => void,
  ): Promise<boolean> => {
    if (!agent) return false;

    const postText = await cleanTweetText(tweet.full_text, tweet.entities);
    const chunks = splitByWords(postText, MAX_POST_GRAPHEMES);
    const createdAtBaseMs = new Date(tweet.created_at).getTime();

    const rootRef = await postSingleRecord({
      text: chunks[0] ?? "",
      createdAt: new Date(createdAtBaseMs).toISOString(),
      embeddedImage,
      embeddedVideo,
      embeddedRecord,
      externalEmbed,
      replyTo,
      run,
    });

    if (!rootRef) return false;

    validTweets[index].bsky = {
      uri: rootRef.uri,
      cid: rootRef.cid,
    };
    // Checkpoint as soon as the root exists, so a stop or failure while posting
    // continuation chunks never leads to a duplicate root on resume.
    onRootPosted(validTweets[index].bsky);

    if (chunks.length <= 1) return true;

    let parentRef = rootRef;
    for (let i = 1; i < chunks.length; i++) {
      const continuation = await postSingleRecord({
        text: chunks[i] ?? "",
        createdAt: new Date(createdAtBaseMs + i * 1000).toISOString(),
        embeddedImage: [],
        embeddedVideo: null,
        embeddedRecord: null,
        externalEmbed: null,
        replyTo: {
          root: { uri: rootRef.uri, cid: rootRef.cid },
          parent: { uri: parentRef.uri, cid: parentRef.cid },
        },
        run,
      });
      if (!continuation) return false;
      parentRef = continuation;
    }

    return true;
  };
  const getXHandle = async () => {
    const findProfileFile = (fileName: string) => {
      for (const [path, file] of fileMap.entries()) {
        if (path.includes(fileName)) {
          return file;
        }
      }
      return null;
    };
    const accountFile = findProfileFile("data/account.js");
    if (!accountFile) {
      throw new Error("account.js file not found in provided data.");
    }
    // If account.js found do this
    const accountContent = await accountFile!.text();

    let accountJson;
    try {
      // Remove 'window.YTD.account.part0 = ' and parse the remaining array
      const cleanContent = accountContent
        .replace(/window\.YTD\.account\.part0 = /, "")
        .trim();
      const accountArray = JSON.parse(cleanContent);
      accountJson = accountArray[0].account; // Access the first account object
    } catch {
      throw new Error("Failed to parse profile data from file");
    }

    return accountJson.username;
  };

  const tweet_to_bsky = async (
    selectedIds: string[] | undefined,
    pace: PaceId,
  ) => {
    if (!agent) throw new Error("Agent not found");
    if (!fileMap.size) throw new Error("No files found");

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    const run: ImportRun = {
      pacer: new ImportPacer(agent.did, PACE_PRESETS[pace]),
      signal: abortController.signal,
    };
    // Set when the run ends early; null means it ran to completion.
    let stopped: StopInfo | null = null;
    let consecutivePostFailures = 0;

    setIsProcessing(true);
    setProgress(0);
    setProcessedCount(0);
    setTotalCount(selectedIds?.length ?? 0);
    setCurrentTweetId(null);
    setImportedCount(0);
    setSkippedExistingCount(0);
    setPacingStatus(null);
    setStopInfo(null);
    setPostsLast24h(run.pacer.countSince(DAY));

    try {
      const tweetsFile = fileMap.get(tweetsLocation!);
      if (!tweetsFile)
        throw new Error(`Tweets file not found at ${tweetsLocation}`);

      const { tweets, validTweets } = await processTweetsData(
        tweetsFile,
        dateRange,
      );

      const selectedSet = selectedIds ? new Set(selectedIds) : null;
      const filteredTweets = selectedSet
        ? validTweets.filter((t) => selectedSet.has(t.tweet.id))
        : validTweets;
      setTotalCount(filteredTweets.length);

      const handle = await getXHandle();
      let importCheckpoint = loadImportCheckpoint(agent.did, handle);
      try {
        const reconciled = await reconcileCheckpoint(agent, importCheckpoint);
        const dropped =
          Object.keys(importCheckpoint).length -
          Object.keys(reconciled).length;
        if (dropped > 0) {
          console.info(
            `${dropped} previously imported post(s) no longer exist on Bluesky; they will be imported again.`,
          );
        }
        importCheckpoint = reconciled;
      } catch (error) {
        if (isAccountBlockedError(error)) throw error;
        console.warn("Unable to verify import checkpoint:", error);
      }
      saveImportCheckpoint(agent.did, handle, importCheckpoint);

      const twitterHandles = [handle.length !== 0 ? handle : "whoisanku"];
      let videoUploadLimits: { canUpload?: boolean } | null = null;

      for (const [index, { tweet }] of filteredTweets.entries()) {
        try {
          if (run.signal.aborted) throw new ImportAbortedError();
          setProgress(Math.round((index / filteredTweets.length) * 100));
          setProcessedCount(index);
          setCurrentTweetId(tweet.id);

          const checkpointedPost = importCheckpoint[tweet.id];
          if (checkpointedPost) {
            filteredTweets[index].bsky = checkpointedPost;
            setSkippedExistingCount((count) => count + 1);
            console.info(`Skipping already imported tweet ${tweet.id}`);
            continue;
          }
          if (cannotPost(tweet, tweets)) continue;

          const media = tweet.extended_entities?.media;
          const embeddedImage: TEmbeddedImage[] = [];
          let embeddedVideo: BlobRef | undefined = undefined;

          if (tweet.extended_entities?.media) {
            for (const mediaItem of tweet.extended_entities.media) {
              const mediaEmbed = await processMedia(mediaItem, tweet.id);
              if (mediaEmbed) embeddedImage.push(mediaEmbed);
              if (embeddedImage.length >= 4) break; // Limit to 4 images
            }
          }
          if (tweet.in_reply_to_screen_name) {
            if (tweet.in_reply_to_screen_name == twitterHandles[0]) {
              // Remove "@screen_name" from the beginning of the tweet's full text
              const replyPrefix = `@${tweet.in_reply_to_screen_name} `;
              tweet.full_text = tweet.full_text.replace(replyPrefix, "").trim();
            } else {
              continue;
            }
          } else if (tweet.in_reply_to_user_id !== undefined) {
            continue;
          }

          if (media?.[0]?.type === "video") {
            const isEmailConfirmed =
              localStorage.getItem("emailConfirmed") === "true";

            if (!isEmailConfirmed) {
              addSkippedVideo(tweet);
            } else {
              // Respect current upload limits (daily quotas, policy restrictions, etc).
              if (!videoUploadLimits) {
                try {
                  const { data: svc } = await agent.getServiceAuth({
                    aud: "did:web:video.bsky.app",
                    lxm: "app.bsky.video.getUploadLimits",
                    exp: Date.now() / 1000 + 60 * 30, // 30 minutes
                  });
                  const res = await fetch(
                    "https://video.bsky.app/xrpc/app.bsky.video.getUploadLimits",
                    {
                      headers: {
                        Authorization: `Bearer ${svc.token}`,
                        Accept: "application/json",
                      },
                    },
                  );
                  videoUploadLimits = await res.json().catch(() => null);
                } catch (error) {
                  console.warn("Unable to fetch video upload limits:", error);
                  videoUploadLimits = null;
                }
              }

              if (videoUploadLimits?.canUpload === false) {
                addSkippedVideo(tweet);
                continue;
              }

              const mediaItem = media[0];
              const highQualityVariant = mediaItem.video_info?.variants.find(
                (variant: VideoVariant) =>
                  variant.bitrate === "2176000" &&
                  variant.content_type === "video/mp4",
              );

              if (highQualityVariant) {
                const video_info = highQualityVariant.url;

                const baseName = video_info.split("/").pop()?.split("?")[0];
                const uploadName = `${tweet.id}-${baseName}`;
                const videoFileName = `${mediaLocation}/${uploadName}`;
                const videoFile = fileMap.get(videoFileName);

                if (videoFile) {
                  const pdsHost = await agent!.getPdsHost();
                  const { data: serviceAuth } = await agent.getServiceAuth({
                    aud: `did:web:${pdsHost}`,
                    lxm: "com.atproto.repo.uploadBlob",
                    exp: Date.now() / 1000 + 60 * 30, // 30 minutes
                  });

                  const token = serviceAuth.token;
                  // Protocol limit: app.bsky.embed.video maxSize is 100_000_000 bytes (~100MB).
                  const MAX_SINGLE_VIDEO_SIZE = 100 * 1024 * 1024;

                  // Check file size
                  if (videoFile.size > MAX_SINGLE_VIDEO_SIZE) {
                    throw new Error(
                      `File size (${(videoFile.size / (1024 * 1024)).toFixed(
                        2,
                      )}MB) exceeds maximum allowed size of 100MB`,
                    );
                  }

                  // Prepare upload URL
                  const uploadUrl = new URL(
                    "https://video.bsky.app/xrpc/app.bsky.video.uploadVideo",
                  );
                  uploadUrl.searchParams.append("did", agent.did);
                  uploadUrl.searchParams.append("name", uploadName);

                  let uploadResponse: Response;
                  let jobStatus: AppBskyVideoDefs.JobStatus;

                  try {
                    const size = videoFile.size;
                    const uploadStream = videoFile.stream();

                    interface ExtendedRequestInit extends RequestInit {
                      duplex: "half";
                    }

                    const fetchOptions: ExtendedRequestInit = {
                      method: "POST",
                      headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "video/mp4",
                        "Content-Length": String(size),
                        Accept: "application/json",
                      },
                      body: uploadStream,
                      duplex: "half",
                    };

                    uploadResponse = await fetch(
                      uploadUrl.toString(),
                      fetchOptions,
                    );

                    if (!uploadResponse.ok) {
                      const errorText = await uploadResponse.text();
                      throw new Error(
                        `Upload failed: ${uploadResponse.status} - ${errorText}`,
                      );
                    }

                    jobStatus =
                      (await uploadResponse.json()) as AppBskyVideoDefs.JobStatus;
                  } catch (error) {
                    const message = getErrorMessage(error);
                    if (message.includes("already_exists")) {
                      const errorData = JSON.parse(message.split(" - ")[1]);

                      jobStatus = {
                        jobId: errorData.jobId,
                        state: errorData.state,
                        did: errorData.did,
                      } as AppBskyVideoDefs.JobStatus;
                    } else {
                      throw error;
                    }
                  }

                  let blob: BlobRef | undefined = jobStatus.blob;

                  const videoAgent = new AtpAgent({
                    service: "https://video.bsky.app",
                  });

                  // A failed job never gets a blob; without these exits this
                  // polled once a second forever.
                  const pollStartedAt = Date.now();
                  while (!blob) {
                    const { data: status } =
                      await videoAgent.app.bsky.video.getJobStatus({
                        jobId: jobStatus.jobId,
                      });

                    if (status.jobStatus.blob) {
                      blob = status.jobStatus.blob;
                      break;
                    }
                    if (status.jobStatus.state === "JOB_STATE_FAILED") {
                      throw new Error(
                        `Video processing failed: ${
                          status.jobStatus.error ??
                          status.jobStatus.message ??
                          status.jobStatus.failureCode ??
                          "unknown error"
                        }`,
                      );
                    }
                    if (Date.now() - pollStartedAt > VIDEO_JOB_TIMEOUT_MS) {
                      throw new Error("Timed out waiting for video processing");
                    }
                    await sleep(2000, run.signal);
                  }

                  embeddedVideo = blob;
                }
              }
            }
          }

          const { embeddedRecord = null } = getEmbeddedUrlAndRecord(
            twitterHandles,
            tweet.entities?.urls || [],
            filteredTweets,
          );

          let replyTo: ReplyRefs | null = null;

          function getReplyRefs(
            twitterHandles: string[],
            tweetData: {
              in_reply_to_screen_name?: string;
              in_reply_to_status_id?: string;
            },
            tweets: Array<{
              tweet: Tweet["tweet"];
              bsky?: { uri: string; cid: string };
            }>,
          ): {
            root: {
              uri: string;
              cid: string;
            };
            parent: {
              uri: string;
              cid: string;
            };
          } | null {
            const { in_reply_to_screen_name, in_reply_to_status_id } =
              tweetData;

            // Validate reply screen name
            if (
              !in_reply_to_screen_name ||
              !twitterHandles.some(
                (handle) => handle === in_reply_to_screen_name,
              )
            ) {
              return null;
            }

            // Find the immediate parent tweet
            const parent = tweets.find(
              ({ tweet }) => tweet.id === in_reply_to_status_id,
            );

            // If no parent found, return null
            if (!parent) {
              return null;
            }

            // Find the root of the thread
            let root = parent;
            while (root?.tweet?.in_reply_to_status_id) {
              const nextRoot = tweets.find(
                ({ tweet }) => tweet.id === root.tweet.in_reply_to_status_id,
              );

              if (!nextRoot) break;
              root = nextRoot;
            }

            // Validate Bluesky metadata
            if (!parent.bsky || !root.bsky) {
              return null;
            }

            return {
              root: {
                uri: root.bsky.uri,
                cid: root.bsky.cid,
              },
              parent: {
                uri: parent.bsky.uri,
                cid: parent.bsky.cid,
              },
            };
          }
          if (tweet.in_reply_to_screen_name) {
            replyTo = getReplyRefs(
              twitterHandles,
              {
                in_reply_to_screen_name: tweet.in_reply_to_screen_name,
                in_reply_to_status_id: tweet.in_reply_to_status_id,
              },
              filteredTweets,
            );
          }
          let externalEmbed: ExternalEmbed | null = null;

          // Other than t.co url within full text
          function extractUrlsFromText(text: string): string[] {
            // Regular expression to match URLs in text
            const urlRegex = /(https?:\/\/[^\s]+)/g;
            return (text.match(urlRegex) || []).filter(
              (url) =>
                !url.startsWith("https://twitter.com") &&
                !url.startsWith("https://x.com") &&
                !url.startsWith("https://t.co/"),
            );
          }

          // For t.co urls within full text
          if (tweet.entities?.urls) {
            for (const urlEntity of tweet.entities.urls) {
              const expandedUrl = urlEntity.expanded_url;
              if (
                expandedUrl &&
                !expandedUrl.startsWith("https://twitter.com") &&
                !expandedUrl.startsWith("https://x.com")
              ) {
                try {
                  externalEmbed = await fetchEmbedUrlCard(
                    expandedUrl,
                    agent!.agent,
                  );
                } catch (error) {
                  console.warn(
                    `Error fetching embed URL card: ${getErrorMessage(error)}`,
                  );
                }
              }
            }
          }

          const textUrls = extractUrlsFromText(tweet.full_text);
          if (textUrls.length > 0) {
            try {
              const embed = await fetchEmbedUrlCard(textUrls[0], agent!.agent);
              if (embed) {
                externalEmbed = embed;
              }
            } catch (error) {
              console.warn(
                `Error fetching embed URL card from full_text: ${getErrorMessage(error)}`,
              );
            }
          }

          let rootPosted = false;
          const didImport = await createPostRecord(
            tweet,
            embeddedImage,
            embeddedVideo,
            embeddedRecord,
            externalEmbed,
            replyTo,
            filteredTweets,
            index,
            run,
            (ref) => {
              rootPosted = true;
              importCheckpoint[tweet.id] = ref;
              saveImportCheckpoint(agent.did, handle, importCheckpoint);
              setImportedCount((count) => count + 1);
            },
          );

          if (didImport) {
            consecutivePostFailures = 0;
            console.info(
              `Imported tweet ${tweet.id}`,
              filteredTweets[index].bsky,
            );
          } else {
            console.warn(
              rootPosted
                ? `Tweet ${tweet.id} was imported, but part of its long text failed to post.`
                : `Tweet ${tweet.id} did not return a Bluesky post ref.`,
            );
            if (++consecutivePostFailures >= MAX_CONSECUTIVE_POST_FAILURES) {
              stopped = {
                kind: "stopped",
                message: `${MAX_CONSECUTIVE_POST_FAILURES} posts in a row failed, so Porto stopped. Bluesky may be limiting this account. Check it in the Bluesky app, then resume; tweets already posted are skipped.`,
              };
              break;
            }
          }
        } catch (error) {
          if (error instanceof ImportAbortedError) {
            stopped = {
              kind: "paused",
              message:
                "Your place is saved. Resume when you're ready; tweets already posted are skipped.",
            };
            break;
          }
          if (isAccountBlockedError(error)) {
            stopped = {
              kind: "stopped",
              message: `${describeAccountBlockedError(error)} Porto stopped so it doesn't keep sending requests. Once the account is restored, resume; tweets already posted are skipped.`,
            };
            break;
          }
          console.error(`Error processing tweet ${tweet.id}:`, error);
        }
      }
    } catch (error) {
      console.error("Error during import:", error);
      stopped = {
        kind: "stopped",
        message: isAccountBlockedError(error)
          ? describeAccountBlockedError(error)
          : `Import failed: ${getErrorMessage(error)}`,
      };
    } finally {
      abortControllerRef.current = null;
      setIsProcessing(false);
      setCurrentTweetId(null);
      setPacingStatus(null);
      setPostsLast24h(run.pacer.countSince(DAY));
      // Only report completion when the run actually finished; a stopped run
      // stays on this step so it can be resumed.
      if (stopped) {
        setStopInfo(stopped);
      } else {
        setProgress(100);
      }
    }
  };

  return {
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
  };
};
