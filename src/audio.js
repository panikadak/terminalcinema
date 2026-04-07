import { spawn, spawnSync } from "node:child_process";
import { getFfmpegPath } from "./binaries.js";

export const AUDIO_SAMPLE_RATE = 44100;
export const AUDIO_CHANNELS = 2;

const MACOS_AUDIO_DELAY_MS = 220;
const FFPLAY_AUDIO_DELAY_MS = 900;

let cachedBackend;

function resolveAudioToolboxPath() {
  if (process.platform !== "darwin") {
    return null;
  }

  const ffmpegPath = getFfmpegPath();
  const check = spawnSync(ffmpegPath, ["-hide_banner", "-muxers"], {
    encoding: "utf8"
  });

  if (check.status === 0 && /audiotoolbox/.test(`${check.stdout}\n${check.stderr}`)) {
    return ffmpegPath;
  }

  return null;
}

function resolveFfplayPath() {
  if (process.env.FFPLAY_PATH) {
    return process.env.FFPLAY_PATH;
  }

  const check = spawnSync("ffplay", ["-version"], {
    stdio: "ignore"
  });

  if (check.status === 0) {
    return "ffplay";
  }

  return null;
}

function resolveAudioBackend() {
  if (cachedBackend !== undefined) {
    return cachedBackend;
  }

  const audioToolboxPath = resolveAudioToolboxPath();

  if (audioToolboxPath) {
    cachedBackend = {
      type: "audiotoolbox",
      command: audioToolboxPath,
      recommendedDelayMs: MACOS_AUDIO_DELAY_MS
    };
    return cachedBackend;
  }

  const ffplayPath = resolveFfplayPath();

  if (ffplayPath) {
    cachedBackend = {
      type: "ffplay",
      command: ffplayPath,
      recommendedDelayMs: FFPLAY_AUDIO_DELAY_MS
    };
    return cachedBackend;
  }

  cachedBackend = null;
  return cachedBackend;
}

export function canPlayAudio() {
  return Boolean(resolveAudioBackend());
}

export function createAudioPlayer() {
  const backend = resolveAudioBackend();

  if (!backend) {
    return null;
  }

  const child = backend.type === "audiotoolbox"
    ? spawn(
      backend.command,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-f",
        "s16le",
        "-ar",
        String(AUDIO_SAMPLE_RATE),
        "-ac",
        String(AUDIO_CHANNELS),
        "-i",
        "pipe:0",
        "-vn",
        "-f",
        "audiotoolbox",
        "-"
      ],
      {
        stdio: ["pipe", "ignore", "pipe"]
      }
    )
    : spawn(
      backend.command,
      [
        "-autoexit",
        "-nodisp",
        "-nostats",
        "-loglevel",
        "error",
        "-fflags",
        "nobuffer",
        "-flags",
        "low_delay",
        "-f",
        "s16le",
        "-ar",
        String(AUDIO_SAMPLE_RATE),
        "-ch_layout",
        AUDIO_CHANNELS === 2 ? "stereo" : "mono",
        "-sync",
        "audio",
        "-i",
        "pipe:0"
      ],
      {
        stdio: ["pipe", "ignore", "pipe"]
      }
    );

  child.backend = backend.type;
  child.recommendedDelayMs = backend.recommendedDelayMs;
  return child;
}
