import fs from "node:fs/promises";
import fsSync from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveYtDlpRelease } from "./yt-dlp-release.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendorDir = process.env.TERMINALCINEMA_VENDOR_DIR || path.join(rootDir, "vendor");
const release = resolveYtDlpRelease();
const binaryName = release.binaryName;
const binaryPath = path.join(vendorDir, binaryName);
const downloadUrl = release.downloadUrl;

function download(url, targetPath) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          "user-agent": "terminalcinema-installer/0.1.7"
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

async function hasLegacyPythonYtDlp() {
  try {
    const handle = await fs.open(binaryPath, "r");
    const buffer = Buffer.alloc(64);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    await handle.close();
    return buffer.subarray(0, bytesRead).toString("utf8").startsWith("#!/usr/bin/env python3");
  } catch {
    return false;
  }
}

async function ensureBinary() {
  await fs.mkdir(vendorDir, { recursive: true });

  try {
    await fs.access(binaryPath);
    if (!release.requiresPython && await hasLegacyPythonYtDlp()) {
      process.stdout.write(`Replacing legacy Python-based yt-dlp at ${binaryPath}\n`);
    } else {
      return;
    }
  } catch {}

  if (release.requiresPython) {
    process.stdout.write(
      `Installing Python-based yt-dlp fallback for ${process.platform}/${process.arch}. Python ${release.minPythonVersion}+ is required on this platform.\n`
    );
  }

  process.stdout.write(`Downloading ${release.downloadName} to ${binaryPath}\n`);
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
