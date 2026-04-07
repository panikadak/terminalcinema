import path from "node:path";
import { fileURLToPath } from "node:url";
import ffmpegStatic from "ffmpeg-static";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ytDlpBinary = process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp";

export function getFfmpegPath() {
  return process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg";
}

export function getYtDlpPath() {
  return path.join(rootDir, "vendor", ytDlpBinary);
}
