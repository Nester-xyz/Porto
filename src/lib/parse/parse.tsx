import { TDateRange } from "@/types/render";
import { Tweet } from "@/types/tweets";
import { decode as decodeHtml } from "he";
import URI from "urijs";

export const findFileFromMap = (
  fileMap: Map<string, File>,
  fileName: string,
): File | null => {
  if (!fileMap || fileMap.size === 0) return null;
  const filePath = Array.from(fileMap.keys()).find((filePath) => {
    const pathParts = filePath.split("/");
    const actualFileName = pathParts[pathParts.length - 1];
    return actualFileName === fileName;
  });
  return filePath ? fileMap.get(filePath) || null : null;
};

export const parseTweetsFile = (content: string): Tweet[] => {
  try {
    const jsonContent = content
      .replace(/^window\.YTD\.tweets\.part0\s*=\s*/, "")
      .replace(/;$/, "")
      .trim();
    return JSON.parse(jsonContent);
  } catch (error) {
    throw new Error(`Failed to parse tweets file: ${error}`, { cause: error });
  }
};

export const isQuote = (tweets: Tweet[], id: string) => {
  const twitterUrlRegex = /^https:\/\/(twitter|x)\.com\//;

  const tweet = tweets.find((tweet) => tweet.tweet.id === id);
  if (!tweet) throw new Error(`Tweet with id ${id} not found`);

  const urls = tweet.tweet.entities!.urls;
  if (urls && urls.length < 0) return false;

  const isQuoted = urls?.find((url) =>
    twitterUrlRegex.test(String(url.expanded_url ?? ""))
  );
  return isQuoted ? true : false;
};

export const isPostValid = (tweet: Tweet["tweet"]) => {
  if (
    tweet.full_text.startsWith("@") ||
    tweet.full_text.startsWith("RT ")
  ) {
    return false;
  }
  return true;
};

export const sortTweetsWithDateRange = (
  tweets: Tweet[],
  dateRange: TDateRange,
) =>
  tweets
    .filter((tweet) => {
      const tweetDate = new Date(tweet.tweet.created_at);
      if (isQuote(tweets, tweet.tweet.id)) return false;
      if (!isPostValid(tweet.tweet)) return false;
      if (dateRange.min_date && tweetDate < dateRange.min_date) return false;
      if (dateRange.max_date && tweetDate > dateRange.max_date) return false;
      return true;
    })
    .sort((a, b) => {
      return (
        new Date(a.tweet.created_at).getTime() -
        new Date(b.tweet.created_at).getTime()
      );
    });

export async function cleanTweetText(
  tweetFullText: string,
  entities?: {
    urls?: Array<{ url?: string; expanded_url?: string }>;
    media?: Array<{ url?: string; expanded_url?: string }>;
  } | null
): Promise<string> {
  let newText = tweetFullText;
  const urls: string[] = [];
  URI.withinString(tweetFullText, (url) => {
    urls.push(url);
    return url;
  });

  const entityExpansions = new Map<string, string>();
  for (const item of entities?.urls ?? []) {
    if (item?.url && item?.expanded_url) entityExpansions.set(item.url, item.expanded_url);
  }
  for (const item of entities?.media ?? []) {
    if (item?.url && item?.expanded_url) entityExpansions.set(item.url, item.expanded_url);
  }

  async function resolveShortURL(url: string) {
    const fromEntities = entityExpansions.get(url);
    if (fromEntities) return fromEntities;

    try {
      const response = await fetch(url, {
        method: "HEAD",
        redirect: "follow",
      });
      return response.url;
    } catch (error) {
      console.warn(`Error parsing url ${url}:`, error);
      return url;
    }
  }

  if (urls.length > 0) {
    const newUrls = await Promise.all(urls.map(resolveShortURL));
    let j = 0;
    newText = URI.withinString(tweetFullText, () => {
      if (
        newUrls[j].startsWith("https://t.co/") ||
        newUrls[j].indexOf("/photo/") > 0 ||
        newUrls[j].indexOf("/video/") > 0
      ) {
        j++;
        return "";
      }
      return newUrls[j++];
    });
  }

  function removeTcoLinks(text: string) {
    const pattern = /(https?:\/\/)?t\.co\/\S+/g;
    const cleanedText = text.replace(pattern, "").trim();
    return cleanedText;
  }

  newText = decodeHtml(newText);
  return removeTcoLinks(newText);
}
