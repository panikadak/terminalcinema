import { setTimeout as delay } from "node:timers/promises";
import { CATALOG } from "./catalog.js";
import { playYoutube } from "./player.js";

const DEFAULTS = {
  audio: true,
  fps: 8,
  duration: 0,
  hold: false,
  intro: true,
  introOnly: false,
  palette: "video",
  showStatus: true
};

const PALETTE_MODES = new Set(["video", "c64"]);
const FILM_MENU = [
  CATALOG.ethereum,
  CATALOG.metropolis
];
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
    "  --fps <number>       target frame rate (default: 8)",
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
    "\u001B[?1049h\u001B[2J\u001B[H\u001B[?25l",
    "\n".repeat(topPadding),
    "\u001B[38;2;255;184;77m",
    ...INTRO_BANNER.map((line) => centerLine(line, columns)),
    "\u001B[0m",
    "",
    "\u001B[38;2;255;255;255m",
    centerLine(copy[0], columns),
    "\u001B[38;2;255;70;70m",
    centerLine(copy[1], columns),
    waitForKey ? "\u001B[38;2;255;184;77m" : "",
    waitForKey ? centerLine(copy[3], columns) : "",
    "\u001B[0m"
  ];

  return lines.join("\n");
}

function buildFilmMenuFrame(selectedIndex) {
  const columns = Math.max(process.stdout.columns || 80, 40);
  const rows = Math.max(process.stdout.rows || 24, 12);
  const lines = [
    "\u001B[?1049h\u001B[2J\u001B[H\u001B[?25l",
    "\u001B[38;2;255;184;77m",
    centerLine("TERMINAL CINEMA", columns),
    "\u001B[0m",
    "",
    "\u001B[38;2;255;255;255m",
    centerLine("SELECT A FILM", columns),
    "\u001B[0m",
    "",
    ...FILM_MENU.map((clip, index) => {
      const selected = selectedIndex === index;
      const prefix = selected ? ">" : " ";
      const color = selected ? "\u001B[38;2;255;184;77m" : "\u001B[38;2;130;214;255m";
      return `${color}${centerLine(`${prefix} ${index + 1}. ${clip.title}`, columns)}\u001B[0m`;
    }),
    "",
    "\u001B[38;2;160;160;160m",
    centerLine("press 1-2, up/down + enter, or q to quit", columns),
    "\u001B[0m"
  ];
  const topPadding = Math.max(Math.floor((rows - lines.length) / 2), 0);

  return [
    lines[0],
    "\n".repeat(topPadding),
    ...lines.slice(1)
  ].join("\n");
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

function promptFilmSelection() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    return Promise.resolve(FILM_MENU[0]);
  }

  return new Promise((resolve) => {
    const stdinWasRaw = process.stdin.isRaw;
    let selectedIndex = 0;

    const cleanup = () => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(Boolean(stdinWasRaw));
      process.stdin.pause();
      process.stdout.write("\u001B[0m\u001B[?25h\u001B[?1049l");
    };

    const redraw = () => {
      process.stdout.write(buildFilmMenuFrame(selectedIndex));
    };

    const choose = () => {
      const clip = FILM_MENU[selectedIndex];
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

      if (text === "1" || text === "2") {
        selectedIndex = Number(text) - 1;
        choose();
        return;
      }

      if (isEnterKey(chunk)) {
        choose();
        return;
      }

      if (isArrowUp(chunk)) {
        selectedIndex = (selectedIndex + FILM_MENU.length - 1) % FILM_MENU.length;
        redraw();
        return;
      }

      if (isArrowDown(chunk)) {
        selectedIndex = (selectedIndex + 1) % FILM_MENU.length;
        redraw();
      }
    };

    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
    redraw();
  });
}

function waitForKeyPress() {
  if (!process.stdin.isTTY) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const stdinWasRaw = process.stdin.isRaw;
    const cleanup = () => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(Boolean(stdinWasRaw));
      process.stdin.pause();
    };
    const onData = () => {
      cleanup();
      resolve();
    };

    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.once("data", onData);
  });
}

async function showIntro(options, { waitForKey = false } = {}) {
  if (!options.intro || !process.stdout.isTTY) {
    return;
  }

  process.stdout.write(renderIntroFrame({ waitForKey }));

  try {
    if (waitForKey) {
      await waitForKeyPress();
    } else {
      await delay(INTRO_DURATION_MS);
    }
  } finally {
    process.stdout.write("\u001B[0m\u001B[?25h\u001B[?1049l");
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
        options.fps = parseNumber(inline ?? readValue(argv, index, flag), flag);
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

  if (options.help) {
    process.stdout.write(`${usage()}\n`);
    return;
  }

  if (options.introOnly) {
    await showIntro(options, {
      waitForKey: true
    });
    return;
  }

  if (!command) {
    await showIntro(options);
    const clip = await promptFilmSelection();
    if (!clip) {
      return;
    }

    await playYoutube(clip.url, {
      ...options,
      intro: false,
      label: clip.title
    });
    return;
  }

  if (command === "ethereum" || command === "metropolis") {
    const clip = CATALOG[command];
    await showIntro(options);
    await playYoutube(clip.url, {
      ...options,
      label: clip.title
    });
    return;
  }

  if (command === "play") {
    const url = positional[1];

    if (!url) {
      throw new Error("`play` needs a YouTube URL.");
    }

    await showIntro(options);
    await playYoutube(url, {
      ...options,
      label: url
    });
    return;
  }

  throw new Error(`Unknown command: ${command}\n\n${usage()}`);
}
