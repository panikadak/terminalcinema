import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { AUDIO_CHANNELS, AUDIO_SAMPLE_RATE, createAudioPlayer } from "./audio.js";
import { getFfmpegPath } from "./binaries.js";
import { TerminalRenderer } from "./renderer.js";
import { getVideoMetadata, createMediaStream } from "./yt-dlp.js";

const FRAME_SCHEDULE_EPSILON_MS = 2;
const AUDIO_STARTUP_TIMEOUT_MS = 1500;

function buildFfmpegArgs({ fps, width, height, duration, audioEnabled }) {
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-re"
  ];

  if (duration > 0) {
    args.push("-t", String(duration));
  }

  args.push(
    "-i",
    "pipe:0",
    "-sn"
  );

  args.push(
    "-map",
    "0:v:0",
    "-vf",
    `fps=${fps},scale=${width}:${height}:flags=lanczos`,
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgb24",
    "pipe:1"
  );

  if (audioEnabled) {
    args.push(
      "-map",
      "0:a:0?",
      "-c:a",
      "pcm_s16le",
      "-ac",
      String(AUDIO_CHANNELS),
      "-ar",
      String(AUDIO_SAMPLE_RATE),
      "-f",
      "s16le",
      "pipe:3"
    );
  } else {
    args.push("-an");
  }

  return args;
}

function isQuitKey(chunk) {
  const text = chunk.toString("utf8");
  return text === "q" || text === "Q" || text === "\u0003";
}

function killProcess(processRef, signal) {
  if (!processRef) {
    return;
  }

  try {
    if (processRef.exitCode === null) {
      processRef.kill(signal);
    }
  } catch {}
}

function isIgnorablePipeError(error) {
  return error?.code === "EPIPE" || error?.code === "ERR_STREAM_DESTROYED";
}

function safeInvoke(action) {
  try {
    action();
  } catch {}
}

function safeDestroy(stream) {
  if (!stream) {
    return;
  }

  safeInvoke(() => {
    if (!stream.destroyed) {
      stream.destroy();
    }
  });
}

export async function playYoutube(url, {
  label = "clip",
  audio = true,
  audioDelayMs,
  fps = 12,
  duration = 0,
  hold = false,
  palette = "video",
  width,
  height,
  showStatus = true,
  manageScreen = true,
  manageInput = true
} = {}) {
  if (!process.stdout.isTTY) {
    throw new Error("This command needs a real TTY terminal.");
  }

  const renderer = new TerminalRenderer({
    title: label,
    fps,
    columns: width || process.stdout.columns,
    rows: height || process.stdout.rows,
    paletteMode: palette,
    showStatus
  });
  const audioPlayer = audio ? createAudioPlayer() : null;
  const effectiveAudioDelayMs = audioPlayer ? (audioDelayMs ?? audioPlayer.recommendedDelayMs ?? 0) : 0;
  const metadataPromise = getVideoMetadata(url)
    .then((metadata) => {
      renderer.title = metadata.title || label;
      return metadata;
    })
    .catch(() => ({
      title: label,
      duration: 0
    }));
  const mediaStream = await createMediaStream(url, {
    audio: Boolean(audioPlayer)
  });
  const ffmpeg = spawn(
    getFfmpegPath(),
    buildFfmpegArgs({
      fps,
      duration,
      audioEnabled: Boolean(audioPlayer),
      ...renderer.getScale()
    }),
    {
      stdio: audioPlayer ? ["pipe", "pipe", "pipe", "pipe"] : ["pipe", "pipe", "pipe"]
    }
  );
  const frameSize = renderer.getFrameSize();
  const frameIntervalMs = 1000 / fps;

  let stdinWasRaw = false;
  let pending = Buffer.alloc(0);
  let stderr = "";
  let audioStderr = "";
  let ffmpegClosed = false;
  let audioClosed = !audioPlayer;
  let closeCode = null;
  let closeSignal = null;
  let abortRequested = false;
  let settled = false;
  let cleanedUp = false;
  let holdListener = null;
  let playbackStartMs = null;
  let audioPrimed = !audioPlayer;
  let nextFrameIndex = 0;
  let frameLoopActive = false;
  let currentResolve = () => {};
  let currentReject = () => {};
  const startupStartedMs = performance.now();

  const cleanup = () => {
    if (cleanedUp) {
      return;
    }

    cleanedUp = true;
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);

    if (process.stdin.isTTY) {
      process.stdin.off("data", onKeyPress);
      if (holdListener) {
        process.stdin.off("data", holdListener);
        holdListener = null;
      }
      if (manageInput) {
        process.stdin.setRawMode(Boolean(stdinWasRaw));
        process.stdin.pause();
      }
    }

    if (manageScreen) {
      renderer.leave();
    }
  };

  const detachStreams = () => {
    safeInvoke(() => mediaStream.unpipe(ffmpeg.stdin));
    safeDestroy(mediaStream);
    safeDestroy(ffmpeg.stdin);
    safeDestroy(ffmpeg.stdout);
    safeDestroy(ffmpeg.stderr);

    if (audioPlayer) {
      safeInvoke(() => ffmpeg.stdio[3]?.unpipe(audioPlayer.stdin));
      safeDestroy(ffmpeg.stdio[3]);
      safeDestroy(audioPlayer.stdin);
    }
  };

  const stopPipeline = (signal) => {
    detachStreams();
    killProcess(mediaStream.ytDlpProcess, signal);
    killProcess(ffmpeg, signal);
    killProcess(audioPlayer, signal);
  };

  const resolveSuccess = (resolve) => {
    if (settled) {
      return;
    }

    if (hold && process.stdin.isTTY && !abortRequested) {
      renderer.writeStatus(" BAES // playback complete // press any key ");
      holdListener = () => {
        settled = true;
        cleanup();
        resolve();
      };
      process.stdin.once("data", holdListener);
      return;
    }

    settled = true;
    cleanup();
    resolve();
  };

  const rejectFailure = (reject, error) => {
    if (settled) {
      return;
    }

    settled = true;
    cleanup();
    reject(error);
  };

  const maybeFinish = (resolve, reject) => {
    if (settled || !ffmpegClosed || !audioClosed) {
      return;
    }

    if (pending.length >= frameSize || frameLoopActive) {
      return;
    }

    if (abortRequested || closeCode === 0 || closeSignal === "SIGINT" || closeSignal === "SIGKILL") {
      stopPipeline("SIGKILL");
      resolveSuccess(resolve);
      return;
    }

    stopPipeline("SIGKILL");
    rejectFailure(reject, new Error(stderr.trim() || `ffmpeg exited with code ${closeCode}`));
  };

  const stop = (resolve) => {
    if (abortRequested) {
      return;
    }

    abortRequested = true;
    stopPipeline("SIGKILL");
    resolveSuccess(resolve);
  };

  const onKeyPress = (chunk) => {
    if (isQuitKey(chunk)) {
      stop(currentResolve);
    }
  };

  const onSignal = () => {
    stop(currentResolve);
  };

  const pumpFrames = async () => {
    if (frameLoopActive || abortRequested || settled) {
      return;
    }

    frameLoopActive = true;

    try {
      while (!abortRequested && pending.length >= frameSize) {
        if (playbackStartMs === null) {
          if (audioPlayer && !audioClosed && !audioPrimed) {
            const waitedForAudioMs = performance.now() - startupStartedMs;

            if (waitedForAudioMs < AUDIO_STARTUP_TIMEOUT_MS) {
              break;
            }
          }

          playbackStartMs = performance.now();
        }

        const now = performance.now();
        const availableFrames = Math.floor(pending.length / frameSize);
        const elapsedFrames = Math.floor((now - playbackStartMs) / frameIntervalMs);
        const behindFrames = Math.max(0, elapsedFrames - nextFrameIndex);

        if (behindFrames > 0 && availableFrames > 1) {
          const dropFrames = Math.min(behindFrames, availableFrames - 1);
          pending = pending.subarray(dropFrames * frameSize);
          nextFrameIndex += dropFrames;
        }

        const targetTimeMs = playbackStartMs + (nextFrameIndex * frameIntervalMs);
        const waitMs = targetTimeMs - performance.now();

        if (waitMs > FRAME_SCHEDULE_EPSILON_MS) {
          await delay(waitMs);
          continue;
        }

        if (pending.length < frameSize) {
          break;
        }

        renderer.render(pending.subarray(0, frameSize));
        pending = pending.subarray(frameSize);
        nextFrameIndex += 1;
      }
    } finally {
      frameLoopActive = false;
      maybeFinish(currentResolve, currentReject);

      if (!abortRequested && !settled && pending.length >= frameSize) {
        queueMicrotask(() => {
          void pumpFrames();
        });
      }
    }
  };

  if (manageScreen) {
    renderer.enter();
  }

  if (process.stdin.isTTY) {
    stdinWasRaw = process.stdin.isRaw;
    if (manageInput) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
    }
    process.stdin.on("data", onKeyPress);
  }

  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  mediaStream.pipe(ffmpeg.stdin);
  void metadataPromise;

  ffmpeg.stderr.on("data", (chunk) => {
    stderr += chunk.toString("utf8");
  });

  if (audioPlayer) {
    ffmpeg.stdio[3].on("data", () => {
      if (!audioPrimed) {
        audioPrimed = true;
      }

      if (playbackStartMs === null) {
        playbackStartMs = performance.now() + effectiveAudioDelayMs;
        queueMicrotask(() => {
          void pumpFrames();
        });
      }
    });

    ffmpeg.stdio[3].pipe(audioPlayer.stdin);

    audioPlayer.stderr.on("data", (chunk) => {
      audioStderr += chunk.toString("utf8");
    });

    audioPlayer.stdin.on("error", (error) => {
      if (!isIgnorablePipeError(error)) {
        stopPipeline("SIGKILL");
      }
    });
  }

  ffmpeg.stdin.on("error", (error) => {
    if (!isIgnorablePipeError(error)) {
      stopPipeline("SIGKILL");
    }
  });

  return new Promise((resolve, reject) => {
    currentResolve = resolve;
    currentReject = reject;

    ffmpeg.stdout.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      void pumpFrames();
    });

    mediaStream.on("error", (error) => {
      if (abortRequested || /Interrupted by user/i.test(error?.message || "")) {
        return;
      }

      stopPipeline("SIGKILL");
      rejectFailure(reject, error);
    });

    ffmpeg.on("error", (error) => {
      stopPipeline("SIGKILL");
      rejectFailure(reject, error);
    });

    ffmpeg.on("close", (code, signal) => {
      ffmpegClosed = true;
      closeCode = code;
      closeSignal = signal;
      killProcess(mediaStream.ytDlpProcess, "SIGKILL");
      maybeFinish(resolve, reject);
    });

    if (audioPlayer) {
      audioPlayer.on("error", (error) => {
        audioClosed = true;

        if (abortRequested) {
          maybeFinish(resolve, reject);
          return;
        }

        stopPipeline("SIGKILL");
        rejectFailure(reject, error);
      });

      audioPlayer.on("close", (code, signal) => {
        audioClosed = true;

        if (!abortRequested && code !== 0 && signal !== "SIGINT" && signal !== "SIGKILL") {
          stopPipeline("SIGKILL");
          rejectFailure(reject, new Error(audioStderr.trim() || `audio player exited with code ${code}`));
          return;
        }

        maybeFinish(resolve, reject);
      });
    }
  });
}
