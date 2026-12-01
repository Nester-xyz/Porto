import { TFileState } from "@/types/render";
import { useCallback, useState } from "react";
import { findFileFromMap } from "@/lib/parse/parse";

export const useFileUpload = (initialFileState: TFileState) => {
  const [fileState, setFileState] = useState<TFileState>(initialFileState);
  const [targetFileFound, setTargetFileFound] = useState(false);

  const onFilesChange = useCallback(
    (files: File[]) => {
      if (!files || files.length === 0) {
        setFileState(initialFileState);
        setTargetFileFound(false);
        return;
      }

      const fileMap = new Map(
        files.map((file) => [file.webkitRelativePath || file.name, file]),
      );
      const tweetsFile = findFileFromMap(fileMap, "tweets.js");

      if (tweetsFile) {
        const parentFolder = tweetsFile.webkitRelativePath
          .split("/")
          .slice(0, -1)
          .join("/");

        setFileState((prev) => ({
          ...prev,
          files,
          fileMap,
          tweetsLocation: tweetsFile.webkitRelativePath,
          mediaLocation: `${parentFolder}/tweets_media`,
        }));
        setTargetFileFound(true);
      } else {
        setFileState((prev) => ({
          ...prev,
          files,
          fileMap,
          tweetsLocation: null,
          mediaLocation: null,
        }));
        setTargetFileFound(false);
      }
    },
    [initialFileState],
  );

  const findFile = useCallback(
    (fileName: string) => {
      return findFileFromMap(fileState.fileMap, fileName);
    },
    [fileState.fileMap],
  );

  return {
    fileState,
    onFilesChange,
    targetFileFound,
    setTargetFileFound,
    findFile,
    setFileState,
  };
};
