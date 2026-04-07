import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { getYtDlpPath } from "./binaries.js";

async function assertBinaryExists() {
  try {
    await fs.access(getYtDlpPath());
  } catch {
    throw new Error("yt-dlp binary is missing. Run `npm install` first so postinstall can fetch it.");
  }
}

async function createProcess(args) {
  await assertBinaryExists();
  return spawn(getYtDlpPath(), args, {
    stdio: ["ignore", "pipe", "pipe"]
  });
}

export async function getVideoMetadata(url) {
  const ytDlp = await createProcess([
    url,
    "--quiet",
    "--no-warnings",
    "--skip-download",
    "--dump-single-json"
  ]);

  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";

    ytDlp.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });

    ytDlp.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });

    ytDlp.on("error", reject);

    ytDlp.on("close", (code, signal) => {
      if (code !== 0 || signal) {
        reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
        return;
      }

      try {
        const info = JSON.parse(stdout);
        resolve({
          title: info.title || "Unknown title",
          duration: Number(info.duration || 0)
        });
      } catch (error) {
        reject(error);
      }
    });
  });
}

export async function createMediaStream(url, { audio = true } = {}) {
  const format = audio
    ? "best[height<=360][vcodec!=none][acodec!=none]/best[vcodec!=none][acodec!=none]/best"
    : "bv*[height<=360]/b[height<=360]/bv*/b";

  const ytDlp = await createProcess([
    url,
    "--quiet",
    "--no-warnings",
    "--no-progress",
    "--format",
    format,
    "--output",
    "-"
  ]);

  let stderr = "";

  ytDlp.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf8");
  });

  ytDlp.on("error", (error) => {
    ytDlp.stdout.emit("error", error);
  });

  ytDlp.on("close", (code, signal) => {
    if (code === 0 || signal === "SIGINT" || signal === "SIGTERM" || signal === "SIGKILL") {
      return;
    }

    ytDlp.stdout.emit("error", new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
  });

  ytDlp.stdout.ytDlpProcess = ytDlp;
  return ytDlp.stdout;
}
