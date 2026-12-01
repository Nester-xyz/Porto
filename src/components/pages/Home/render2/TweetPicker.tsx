import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tweet } from "@/types/tweets";
import { displayTweetText, formatTweetDate } from "@/lib/parse/display";

const PAGE_SIZE = 50;

const TweetPicker = ({
  tweets,
  selectedIds,
  setSelectedIds,
}: {
  tweets: Tweet[];
  selectedIds: string[];
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
}) => {
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? tweets.filter((t) => t.tweet.full_text.toLowerCase().includes(q))
      : tweets;
  }, [tweets, query]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((t) => selected.has(t.tweet.id));

  // Select all / none acts on the tweets currently shown by the search.
  const toggleAll = () => {
    const ids = filtered.map((t) => t.tweet.id);
    if (allFilteredSelected) {
      const drop = new Set(ids);
      setSelectedIds((prev) => prev.filter((id) => !drop.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const toggle = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );

  return (
    <section aria-labelledby="picker-heading" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="picker-heading" className="text-[15px] font-extrabold">
          Tweets
        </h2>
        <span className="text-sm text-muted-foreground">
          {selectedIds.length.toLocaleString()} of{" "}
          {tweets.length.toLocaleString()} selected
        </span>
      </div>
      <div className="overflow-hidden rounded-2xl border">
        <div className="flex items-center gap-1.5 border-b p-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search tweets"
              placeholder="Search tweets"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="border-0 pl-9"
            />
          </div>
          <Button
            variant="secondary"
            className="shrink-0"
            onClick={toggleAll}
            disabled={filtered.length === 0}
          >
            {allFilteredSelected ? "Select none" : "Select all"}
          </Button>
        </div>
        <ul className="max-h-60 overflow-y-auto">
          {filtered.slice(0, visibleCount).map(({ tweet }) => (
            <li key={tweet.id} className="border-b last:border-b-0">
              <label className="flex cursor-pointer gap-3 px-4 py-2.5 hover:bg-secondary">
                <input
                  type="checkbox"
                  className="mt-0.5 size-[18px] shrink-0 accent-primary"
                  checked={selected.has(tweet.id)}
                  onChange={() => toggle(tweet.id)}
                />
                <span className="min-w-0">
                  <span className="line-clamp-2 text-[15px] leading-snug">
                    {displayTweetText(tweet.full_text) || "(no text)"}
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    {formatTweetDate(tweet.created_at)}
                  </span>
                </span>
              </label>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">
              No tweets match "{query.trim()}".
            </li>
          )}
        </ul>
        {filtered.length > visibleCount && (
          <div className="border-t p-1.5">
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more
            </Button>
          </div>
        )}
      </div>
    </section>
  );
};

export default TweetPicker;
