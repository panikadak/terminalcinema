import fs from "node:fs/promises";
import fsSync from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendorDir = path.join(rootDir, "vendor");
const binaryName = process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp";
const binaryPath = path.join(vendorDir, binaryName);
const downloadUrl = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${binaryName}`;

function download(url, targetPath) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          "user-agent": "terminalcinema-installer/0.1.1"
        }
      },
      (response) => {
        if (
          response.statusCode &&
          response.statusCode >= 300 &&
          response.statusCode < 400 &&
          response.headers.location
        ) {
          response.resume();
          download(new URL(response.headers.location, url).toString(), targetPath)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (response.statusCode !== 200) {
          response.resume();
          reject(new Error(`yt-dlp download failed with status ${response.statusCode}`));
          return;
        }

        const file = fsSync.createWriteStream(targetPath);
        response.pipe(file);

        file.on("finish", () => {
          file.close(resolve);
        });

        file.on("error", (error) => {
          file.close(() => reject(error));
        });
      }
    );

    request.on("error", reject);
  });
}

async function ensureBinary() {
  await fs.mkdir(vendorDir, { recursive: true });

  try {
    await fs.access(binaryPath);
    return;
  } catch {}

  process.stdout.write(`Downloading yt-dlp to ${binaryPath}\n`);
  await download(downloadUrl, binaryPath);

  if (process.platform !== "win32") {
    await fs.chmod(binaryPath, 0o755);
  }
}

ensureBinary().catch((error) => {
  const message = error?.message || String(error);
  process.stderr.write(`postinstall failed: ${message}\n`);
  process.exit(1);
});
