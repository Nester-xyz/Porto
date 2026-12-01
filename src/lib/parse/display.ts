import { decode as decodeHtml } from "he";

// Tweet text for previews: decode entities and drop t.co short links.
export const displayTweetText = (fullText: string): string =>
  decodeHtml(fullText)
    .replace(/https?:\/\/t\.co\/\w+/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const formatTweetDate = (createdAt: string): string => {
  const date = new Date(createdAt);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const formatCount = (n: number): string => n.toLocaleString();
