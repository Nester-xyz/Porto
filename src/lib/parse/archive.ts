// What the user's chosen folder contains, for the archive step's checklist.
export type ArchiveInfo = {
  folderName: string;
  fileCount: number;
  hasTweets: boolean;
  hasAccount: boolean;
  images: number;
  videos: number;
};

const IMAGE_EXT = /\.(jpe?g|png|gif|webp)$/i;
const VIDEO_EXT = /\.(mp4|mov|m4v)$/i;

export const inspectArchive = (files: File[]): ArchiveInfo => {
  const first = files[0];
  const folderName = first?.webkitRelativePath
    ? first.webkitRelativePath.split("/")[0]
    : files.length === 1
      ? first.name
      : `${files.length} files`;

  let hasTweets = false;
  let hasAccount = false;
  let images = 0;
  let videos = 0;

  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    if (file.name === "tweets.js") hasTweets = true;
    // Same check the importer uses to read the X handle.
    if (path.includes("data/account.js")) hasAccount = true;
    if (/(^|\/)tweets_media\//.test(path)) {
      if (IMAGE_EXT.test(file.name)) images++;
      else if (VIDEO_EXT.test(file.name)) videos++;
    }
  }

  return {
    folderName,
    fileCount: files.length,
    hasTweets,
    hasAccount,
    images,
    videos,
  };
};
