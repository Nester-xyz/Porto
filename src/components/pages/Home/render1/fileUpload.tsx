import React, { useState } from "react";
import { Folder, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button-variants";
import { CheckItem } from "@/components/transit";
import { ArchiveInfo } from "@/lib/parse/archive";

type FileUploadProps = {
  files: File[];
  archive: ArchiveInfo;
  tweetCount?: number;
  onFilesChange: (files: File[]) => void;
};

const INPUT_ID = "archive-input";

const FolderInput = ({
  onFiles,
}: {
  onFiles: (files: FileList | null) => void;
}) => (
  <input
    id={INPUT_ID}
    type="file"
    className="sr-only"
    onChange={(e) => {
      onFiles(e.target.files);
      // Allow picking the same folder again after a change.
      e.target.value = "";
    }}
    {...({
      webkitdirectory: "true",
      directory: "true",
    } as React.InputHTMLAttributes<HTMLInputElement>)}
  />
);

const FileUpload: React.FC<FileUploadProps> = ({
  files,
  archive,
  tweetCount,
  onFilesChange,
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (newFiles: FileList | null) => {
    if (newFiles && newFiles.length > 0) onFilesChange(Array.from(newFiles));
  };

  const dragProps = {
    onDragEnter: (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(true);
    },
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDragLeave: (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      handleFiles(e.dataTransfer.files);
    },
  };

  if (files.length === 0) {
    return (
      <label
        htmlFor={INPUT_ID}
        {...dragProps}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
          isDragging
            ? "border-primary bg-tint"
            : "border-input hover:border-primary",
        )}
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-tint text-primary">
          <FolderOpen className="size-7" aria-hidden="true" />
        </span>
        <span className="text-[17px] font-extrabold">
          Choose your archive folder
        </span>
        <span className="text-sm text-muted-foreground">
          The folder you unzipped from X. It has a <b>data</b> folder inside.
        </span>
        <span className={buttonVariants({ size: "sm" })}>Choose folder</span>
        <span className="text-[13px] text-muted-foreground">
          Folders can't be dragged in, so click to choose.
        </span>
        <FolderInput onFiles={handleFiles} />
      </label>
    );
  }

  const ok = archive.hasTweets && archive.hasAccount;

  return (
    <section
      aria-label="Selected archive"
      {...dragProps}
      className={cn(
        "flex flex-col gap-3 rounded-2xl border-2 px-4 py-3.5",
        ok ? "border-primary" : "border-destructive",
        isDragging && "bg-tint",
      )}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-tint text-primary">
          <Folder className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold" title={archive.folderName}>
            {archive.folderName}
          </div>
          <div className="text-sm text-muted-foreground">
            {archive.fileCount.toLocaleString()} files
          </div>
        </div>
        <label
          htmlFor={INPUT_ID}
          className={cn(
            buttonVariants({ variant: "secondary", size: "sm" }),
            "h-11 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
          )}
        >
          Change
          <FolderInput onFiles={handleFiles} />
        </label>
      </div>

      <ul className="flex flex-col gap-2 border-t pt-3">
        <CheckItem ok={archive.hasTweets}>
          {archive.hasTweets ? (
            <>
              <b>tweets.js</b>
              {tweetCount !== undefined
                ? ` with ${tweetCount.toLocaleString()} tweets`
                : " found"}
            </>
          ) : (
            <>
              <b>tweets.js</b> not found. Choose the folder that has a{" "}
              <b>data</b> folder inside.
            </>
          )}
        </CheckItem>
        {archive.images + archive.videos > 0 && (
          <CheckItem ok>
            <b>tweets_media</b> with {archive.images.toLocaleString()} images
            and {archive.videos.toLocaleString()} videos
          </CheckItem>
        )}
        <CheckItem ok={archive.hasAccount}>
          {archive.hasAccount ? (
            <>
              <b>account.js</b> found
            </>
          ) : (
            <>
              <b>account.js</b> not found. Porto needs it to keep your threads
              together.
            </>
          )}
        </CheckItem>
      </ul>
    </section>
  );
};

export default FileUpload;
