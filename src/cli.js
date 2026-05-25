import { setTimeout as delay } from "node:timers/promises";
import { loadFilmByLabel, loadFilmCatalog } from "./film-catalog.js";
import { playYoutube } from "./player.js";

const DEFAULTS = {
  audio: true,
  fps: null,
  duration: 0,
  hold: false,
  intro: true,
  introOnly: false,
  palette: "video",
  showStatus: true
};

const PALETTE_MODES = new Set(["video", "c64"]);
const INTRO_DURATION_MS = 1300;
const BAES_BANNER = [
  "░▒▓███████▓▒░ ░▒▓██████▓▒░░▒▓████████▓▒░░▒▓███████▓▒░ ",
  "░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░      ░▒▓█▓▒░        ",
  "░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░      ░▒▓█▓▒░        ",
  "░▒▓███████▓▒░░▒▓████████▓▒░▒▓██████▓▒░  ░▒▓██████▓▒░  ",
  "░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░             ░▒▓█▓▒░ ",
  "░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░░▒▓█▓▒░▒▓█▓▒░             ░▒▓█▓▒░ ",
  "░▒▓███████▓▒░░▒▓█▓▒░░▒▓█▓▒░▒▓████████▓▒░▒▓███████▓▒░  "
];
const DOLLAR_MARK = [
  "   ░▒▓█▓▒░     ",
  "░▒▓███████▓▒░  ",
  "░▒▓█▓▒░        ",
  "░▒▓█▓▒░        ",
  " ░▒▓██████▓▒░  ",
  "        ░▒▓█▓▒░",
  "        ░▒▓█▓▒░",
  "░▒▓███████▓▒░  ",
  "    ░▒▓█▓▒░    "
];
const BAES_BANNER_WIDTH = BAES_BANNER[0].length;
const INTRO_BANNER = DOLLAR_MARK.map((line, index) => {
  const baesLine = index === 0 || index === DOLLAR_MARK.length - 1
    ? "".padEnd(BAES_BANNER_WIDTH)
    : BAES_BANNER[index - 1];

  return `${line}${baesLine}`;
});
const INTRO_COPY = [
  "TERMINAL CINEMA",
  "BROUGHT TO YOU BY BARIO ENTERTAINMENT SYSTEM"
];
const CANVAS_STYLE = "\u001B[40m\u001B[97m";
const RESET_TO_CANVAS = "\u001B[0m\u001B[40m\u001B[97m";
const CANVAS_RESET = "\u001B[0m";
const ENTER_FULLSCREEN = `\u001B[?1049h${CANVAS_STYLE}\u001B[2J\u001B[H\u001B[?25l`;
const CLEAR_FULLSCREEN = `${CANVAS_STYLE}\u001B[2J\u001B[H\u001B[?25l`;
const LEAVE_FULLSCREEN = "\u001B[0m\u001B[?25h\u001B[?1049l";

function usage() {
  return [
    "Usage:",
    "  npx terminalcinema",
    "  npx terminalcinema ethereum",
    "  npx terminalcinema metropolis",
    "  npx terminalcinema --duration 45 --hold",
    "  npx terminalcinema play <youtube-url>",
    "",
    "Options:",
    "  --mute               disable audio playback",
    "  --audio-delay-ms <n> delay video start to match audio startup (default: auto)",
    "  --fps <number|auto>  target frame rate (default: auto)",
    "  --duration <secs>    stop after N seconds",
    "  --hold               wait for a key before leaving the screen",
    "  --palette <mode>     color mode: video or c64 (default: video)",
    "  --width <cols>       force terminal width in characters",
    "  --height <rows>      force terminal height in rows",
    "  --no-status          hide the bottom status bar",
    "  --no-intro           skip the BAES startup splash",
    "  --intro-only         show the BAES startup splash and exit",
    "  --help               show this help"
  ].join("\n");
}

function centerLine(line, width) {
  if (line.length >= width) {
    return line.slice(0, width);
  }

  return `${" ".repeat(Math.floor((width - line.length) / 2))}${line}`;
}

function safeWrite(output) {
  if (!process.stdout.writable) {
    return;
  }

  try {
    process.stdout.write(output);
  } catch (error) {
    if (error?.code !== "EPIPE") {
      throw error;
    }
  }
}

function enterFullscreen() {
  if (!process.stdout.isTTY) {
    return;
  }

  safeWrite(ENTER_FULLSCREEN);
}

function leaveFullscreen() {
  if (!process.stdout.isTTY) {
    return;
  }

  safeWrite(LEAVE_FULLSCREEN);
}

function renderIntroFrame({ waitForKey = false } = {}) {
  const columns = Math.max(process.stdout.columns || 80, 40);
  const rows = Math.max(process.stdout.rows || 24, 12);
  const copy = waitForKey
    ? [...INTRO_COPY, "", "press any key to continue"]
    : INTRO_COPY;
  const content = [
    ...INTRO_BANNER,
    "",
    ...copy
  ];
  const topPadding = Math.max(Math.floor((rows - content.length) / 2), 0);
  const lines = [
    CLEAR_FULLSCREEN,
    "\n".repeat(topPadding),
    "\u001B[38;2;255;184;77m",
    ...INTRO_BANNER.map((line) => centerLine(line, columns)),
    RESET_TO_CANVAS,
    "",
    "\u001B[38;2;255;255;255m",
    centerLine(copy[0], columns),
    "\u001B[38;2;255;70;70m",
    centerLine(copy[1], columns),
    waitForKey ? "\u001B[38;2;255;184;77m" : "",
    waitForKey ? centerLine(copy[3], columns) : "",
    RESET_TO_CANVAS
  ];

  return lines.join("\n");
}

function buildFilmMenuFrame(selectedIndex, films) {
  const columns = Math.max(process.stdout.columns || 80, 40);
  const rows = Math.max(process.stdout.rows || 24, 12);
  const lines = [
    CLEAR_FULLSCREEN,
    "\u001B[38;2;255;184;77m",
    centerLine("TERMINAL CINEMA", columns),
    RESET_TO_CANVAS,
    "",
    "\u001B[38;2;255;255;255m",
    centerLine("SELECT A FILM", columns),
    RESET_TO_CANVAS,
    "",
    ...films.map((clip, index) => {
      const selected = selectedIndex === index;
      const prefix = selected ? ">" : " ";
      const color = selected ? "\u001B[38;2;255;184;77m" : "\u001B[38;2;130;214;255m";
      return `${color}${centerLine(`${prefix} ${index + 1}. ${clip.title}`, columns)}${RESET_TO_CANVAS}`;
    }),
    "",
    "\u001B[38;2;160;160;160m",
    centerLine(`press 1-${Math.min(films.length, 9)}, up/down + enter, or q to quit`, columns),
    RESET_TO_CANVAS
  ];
  const topPadding = Math.max(Math.floor((rows - lines.length) / 2), 0);

  return [
    lines[0],
    "\n".repeat(topPadding),
    ...lines.slice(1)
  ].join("\n");
}

function buildLoadingFrame(title, detailLines = [], footer = "") {
  const columns = Math.max(process.stdout.columns || 80, 40);
  const rows = Math.max(process.stdout.rows || 24, 12);
  const body = [
    "",
    "░▒▓███████▓▒░",
    "",
    title.toUpperCase(),
    ...detailLines,
    "",
    footer || "please wait"
  ];
  const topPadding = Math.max(Math.floor((rows - body.length) / 2), 0);
  const lines = [
    CLEAR_FULLSCREEN,
    "\n".repeat(topPadding),
    "\u001B[38;2;255;184;77m",
    centerLine(body[1], columns),
    RESET_TO_CANVAS,
    "",
    "\u001B[38;2;255;255;255m",
    centerLine(body[3], columns),
    RESET_TO_CANVAS,
    ...detailLines.map((line) => `\u001B[38;2;130;214;255m${centerLine(line, columns)}${RESET_TO_CANVAS}`),
    "",
    `\u001B[38;2;160;160;160m${centerLine(footer || "please wait", columns)}${RESET_TO_CANVAS}`
  ];

  return lines.join("\n");
}

function showLoadingScreen(title, detailLines = [], footer = "") {
  if (!process.stdout.isTTY) {
    return;
  }

  safeWrite(buildLoadingFrame(title, detailLines, footer));
}

function showBlankScreen() {
  if (!process.stdout.isTTY) {
    return;
  }

  safeWrite(CLEAR_FULLSCREEN);
}

export function formatCanvasTextBlock(text) {
  return `${CANVAS_STYLE}${text}${CANVAS_RESET}`;
}

function isEnterKey(chunk) {
  const text = chunk.toString("utf8");
  return text === "\r" || text === "\n";
}

function isArrowUp(chunk) {
  return chunk.toString("utf8") === "\u001B[A";
}

function isArrowDown(chunk) {
  return chunk.toString("utf8") === "\u001B[B";
}

function promptFilmSelection(films, { manageInput = true } = {}) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    return Promise.resolve(films[0]);
  }

  return new Promise((resolve) => {
    const stdinWasRaw = process.stdin.isRaw;
    let selectedIndex = 0;

    const cleanup = () => {
      process.stdin.off("data", onData);
      if (manageInput) {
        process.stdin.setRawMode(Boolean(stdinWasRaw));
        process.stdin.pause();
      }
      safeWrite(RESET_TO_CANVAS);
    };

    const redraw = () => {
      process.stdout.write(buildFilmMenuFrame(selectedIndex, films));
    };

    const choose = () => {
      const clip = films[selectedIndex];
      cleanup();
      resolve(clip);
    };

    const onData = (chunk) => {
      const text = chunk.toString("utf8");

      if (text === "q" || text === "Q" || text === "\u0003") {
        cleanup();
        resolve(null);
        return;
      }

      const numberKey = Number(text);
      if (text.length === 1 && Number.isInteger(numberKey) && numberKey >= 1 && numberKey <= Math.min(films.length, 9)) {
        selectedIndex = numberKey - 1;
        choose();
        return;
      }

      if (isEnterKey(chunk)) {
        choose();
        return;
      }

      if (isArrowUp(chunk)) {
        selectedIndex = (selectedIndex + films.length - 1) % films.length;
        redraw();
        return;
      }

      if (isArrowDown(chunk)) {
        selectedIndex = (selectedIndex + 1) % films.length;
        redraw();
      }
    };

    if (manageInput) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
    }
    process.stdin.on("data", onData);
    redraw();
  });
}

function waitForKeyPress({ manageInput = true } = {}) {
  if (!process.stdin.isTTY) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const stdinWasRaw = process.stdin.isRaw;
    const cleanup = () => {
      process.stdin.off("data", onData);
      if (manageInput) {
        process.stdin.setRawMode(Boolean(stdinWasRaw));
        process.stdin.pause();
      }
    };
    const onData = () => {
      cleanup();
      resolve();
    };

    if (manageInput) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
    }
    process.stdin.once("data", onData);
  });
}

async function showIntro(options, { waitForKey = false, manageInput = true } = {}) {
  if (!options.intro || !process.stdout.isTTY) {
    return;
  }

  process.stdout.write(renderIntroFrame({ waitForKey }));

  try {
    if (waitForKey) {
      await waitForKeyPress({ manageInput });
    } else {
      await delay(INTRO_DURATION_MS);
    }
  } finally {
    safeWrite(RESET_TO_CANVAS);
  }
}

function readValue(argv, index, flag) {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} needs a value.`);
  }

  return value;
}

function parseNumber(input, label) {
  const value = Number(input);

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }

  return value;
}

function parseFpsValue(input) {
  const value = String(input).toLowerCase();

  if (value === "auto") {
    return null;
  }

  return parseNumber(input, "--fps");
}

function resolvePlaybackFps(options) {
  if (typeof options.fps === "number") {
    return options.fps;
  }

  const columns = options.width || process.stdout.columns || 80;
  const rows = options.height || process.stdout.rows || 24;
  const area = columns * rows;

  if (area <= 2200) {
    return 16;
  }

  if (area <= 3200) {
    return 12;
  }

  if (area <= 4500) {
    return 10;
  }

  return 8;
}

function parseNonNegativeNumber(input, label) {
  const value = Number(input);

  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be zero or a positive number.`);
  }

  return value;
}

function parsePaletteMode(input) {
  const value = String(input).toLowerCase();

  if (!PALETTE_MODES.has(value)) {
    throw new Error(`--palette must be one of: ${[...PALETTE_MODES].join(", ")}`);
  }

  return value;
}

function parseArgs(argv) {
  const positional = [];
  const options = { ...DEFAULTS };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (!token.startsWith("--")) {
      positional.push(token);
      continue;
    }

    const [flag, inline] = token.split("=", 2);

    switch (flag) {
      case "--mute":
        options.audio = false;
        break;
      case "--fps":
        options.fps = parseFpsValue(inline ?? readValue(argv, index, flag));
        if (inline === undefined) {
          index += 1;
        }
        break;
      case "--audio-delay-ms":
        options.audioDelayMs = parseNonNegativeNumber(inline ?? readValue(argv, index, flag), flag);
        if (inline === undefined) {
          index += 1;
        }
        break;
      case "--duration":
        options.duration = parseNumber(inline ?? readValue(argv, index, flag), flag);
        if (inline === undefined) {
          index += 1;
        }
        break;
      case "--width":
        options.width = parseNumber(inline ?? readValue(argv, index, flag), flag);
        if (inline === undefined) {
          index += 1;
        }
        break;
      case "--palette":
        options.palette = parsePaletteMode(inline ?? readValue(argv, index, flag));
        if (inline === undefined) {
          index += 1;
        }
        break;
      case "--height":
        options.height = parseNumber(inline ?? readValue(argv, index, flag), flag);
        if (inline === undefined) {
          index += 1;
        }
        break;
      case "--no-status":
        options.showStatus = false;
        break;
      case "--no-intro":
        options.intro = false;
        break;
      case "--intro-only":
        options.introOnly = true;
        options.intro = true;
        break;
      case "--hold":
        options.hold = true;
        break;
      case "--help":
        options.help = true;
        break;
      default:
        throw new Error(`Unknown flag: ${flag}`);
    }
  }

  return {
    positional,
    options
  };
}

export async function main(argv = process.argv.slice(2)) {
  const { positional, options } = parseArgs(argv);
  const command = positional[0];
  const useFullscreen = process.stdout.isTTY && !options.help;
  const useManagedInput = useFullscreen && process.stdin.isTTY;
  const stdinWasRaw = useManagedInput ? process.stdin.isRaw : false;
  const playbackOptions = {
    ...options,
    fps: resolvePlaybackFps(options)
  };

  if (options.help) {
    process.stdout.write(`${formatCanvasTextBlock(`${usage()}\n`)}`);
    return;
  }

  try {
    if (useFullscreen) {
      enterFullscreen();
    }

    if (useManagedInput) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
    }

    if (options.introOnly) {
      await showIntro(options, {
        waitForKey: true,
        manageInput: !useManagedInput
      });
      return;
    }

    if (!command) {
      await showIntro(options, {
        manageInput: !useManagedInput
      });
      showBlankScreen();
      const films = await loadFilmCatalog();
      const clip = await promptFilmSelection(films, {
        manageInput: !useManagedInput
      });
      if (!clip) {
        return;
      }

      showLoadingScreen(
        "Preparing Playback",
        [clip.title],
        "starting the projector"
      );
      await playYoutube(clip.url, {
        ...playbackOptions,
        intro: false,
        label: clip.title,
        manageScreen: false,
        manageInput: !useManagedInput
      });
      return;
    }

    if (command === "play") {
      const url = positional[1];

      if (!url) {
        throw new Error("`play` needs a YouTube URL.");
      }

      await showIntro(options, {
        manageInput: !useManagedInput
      });
      showLoadingScreen(
        "Preparing Playback",
        [url],
        "starting the projector"
      );
      await playYoutube(url, {
        ...playbackOptions,
        label: url,
        manageScreen: false,
        manageInput: !useManagedInput
      });
      return;
    }

    if (useFullscreen) {
      showLoadingScreen(
        "Looking Up Film",
        [command],
        "checking the live BAES catalog"
      );
    }

    const clip = await loadFilmByLabel(command);
    if (clip) {
      await showIntro(options, {
        manageInput: !useManagedInput
      });
      showLoadingScreen(
        "Preparing Playback",
        [clip.title],
        "starting the projector"
      );
      await playYoutube(clip.url, {
        ...playbackOptions,
        label: clip.title,
        manageScreen: false,
        manageInput: !useManagedInput
      });
      return;
    }

    throw new Error(`Unknown command: ${command}\n\n${usage()}`);
  } finally {
    if (useManagedInput) {
      process.stdin.setRawMode(Boolean(stdinWasRaw));
      process.stdin.pause();
    }

    if (useFullscreen) {
      leaveFullscreen();
    }
  }
}
