import { getPaletteColor, getPaletteDistance, quantizeToPalette } from "./palette.js";

const QUADRANTS = [
  " ",
  "▘",
  "▝",
  "▀",
  "▖",
  "▌",
  "▞",
  "▛",
  "▗",
  "▚",
  "▐",
  "▜",
  "▄",
  "▙",
  "▟",
  "█"
];
const CANVAS_STYLE = "\u001B[40m\u001B[97m";
const STANDARD_BLACK_BG = "\u001B[40m";
const RESET_TO_CANVAS = "\u001B[0m\u001B[40m\u001B[97m";

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function truncate(text, width) {
  if (text.length <= width) {
    return text;
  }

  if (width <= 1) {
    return text.slice(0, width);
  }

  return `${text.slice(0, width - 1)}…`;
}

function padStatus(text, width) {
  if (text.length >= width) {
    return text.slice(0, width);
  }

  return text + " ".repeat(width - text.length);
}

function formatElapsed(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function rgbToAnsi256([r, g, b]) {
  if (r === g && g === b) {
    if (r < 8) {
      return 16;
    }

    if (r > 248) {
      return 231;
    }

    return Math.round((((r - 8) / 247) * 24)) + 232;
  }

  const red = Math.round((r / 255) * 5);
  const green = Math.round((g / 255) * 5);
  const blue = Math.round((b / 255) * 5);
  return 16 + (36 * red) + (6 * green) + blue;
}

function supportsTrueColor() {
  const term = process.env.TERM || "";
  const colorTerm = process.env.COLORTERM || "";
  const termProgram = process.env.TERM_PROGRAM || "";
  const forceColor = process.env.FORCE_COLOR;

  if (forceColor === "0" || "NO_COLOR" in process.env) {
    return false;
  }

  if (/truecolor|24bit/i.test(term) || /truecolor|24bit/i.test(colorTerm)) {
    return true;
  }

  if (process.env.WT_SESSION) {
    return true;
  }

  return [
    "iTerm.app",
    "vscode",
    "WarpTerminal",
    "WezTerm",
    "Hyper",
    "ghostty",
    "JetBrains-JediTerm"
  ].includes(termProgram);
}

function resolveColorMode() {
  return supportsTrueColor() ? "truecolor" : "ansi256";
}

function buildAnsiColor(mode, [r, g, b], colorMode = "truecolor") {
  if (colorMode === "ansi256") {
    return `\u001B[${mode};5;${rgbToAnsi256([r, g, b])}m`;
  }

  return `\u001B[${mode};2;${r};${g};${b}m`;
}

function buildStatusLine(text, width, colorMode) {
  return `${STANDARD_BLACK_BG}${buildAnsiColor(38, [255, 255, 255], colorMode)}${padStatus(truncate(text, width), width)}${RESET_TO_CANVAS}`;
}

function squaredDistance(left, right) {
  const dr = left[0] - right[0];
  const dg = left[1] - right[1];
  const db = left[2] - right[2];
  return (dr * dr) + (dg * dg) + (db * db);
}

function luminance([r, g, b]) {
  return (0.2126 * r) + (0.7152 * g) + (0.0722 * b);
}

function clampChannel(value) {
  return clamp(Math.round(value), 0, 255);
}

function averageColor(samples) {
  if (samples.length === 0) {
    return [0, 0, 0];
  }

  let red = 0;
  let green = 0;
  let blue = 0;

  for (const sample of samples) {
    red += sample[0];
    green += sample[1];
    blue += sample[2];
  }

  return [
    clampChannel(red / samples.length),
    clampChannel(green / samples.length),
    clampChannel(blue / samples.length)
  ];
}

function boostColor([r, g, b]) {
  const average = (r + g + b) / 3;
  const saturationBoost = 1.22;
  const shadowLift = 6;

  return [
    clampChannel(average + ((r - average) * saturationBoost) + shadowLift),
    clampChannel(average + ((g - average) * saturationBoost) + shadowLift),
    clampChannel(average + ((b - average) * saturationBoost) + shadowLift)
  ];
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

export class TerminalRenderer {
  constructor({
    title,
    fps,
    columns = process.stdout.columns,
    rows = process.stdout.rows,
    paletteMode = "video",
    showStatus = true
  }) {
    this.title = title;
    this.fps = fps;
    this.paletteMode = paletteMode;
    this.colorMode = resolveColorMode();
    this.showStatus = showStatus;
    this.columns = clamp(columns || 80, 20, 240);
    this.rows = clamp(rows || 24, 8, 120);
    this.statusRows = showStatus ? 1 : 0;
    this.textRows = Math.max(this.rows - this.statusRows, 4);
    this.pixelWidth = this.columns * 2;
    this.pixelHeight = this.textRows * 2;
    this.frameCount = 0;
  }

  enter() {
    safeWrite(`\u001B[?1049h${CANVAS_STYLE}\u001B[2J\u001B[H\u001B[?25l`);
  }

  leave() {
    safeWrite("\u001B[0m\u001B[?25h\u001B[?1049l");
  }

  writeStatus(text) {
    if (!this.showStatus) {
      return;
    }

    safeWrite(`\u001B[${this.rows};1H${buildStatusLine(text, this.columns, this.colorMode)}`);
  }

  getFrameSize() {
    return this.pixelWidth * this.pixelHeight * 3;
  }

  getScale() {
    return {
      width: this.pixelWidth,
      height: this.pixelHeight
    };
  }

  render(frame) {
    let output = `\u001B[H${CANVAS_STYLE}`;
    let activeForeground = "";
    let activeBackground = "";

    for (let y = 0; y < this.pixelHeight; y += 2) {
      for (let x = 0; x < this.pixelWidth; x += 2) {
        const cell = this.#cellFor(frame, x, y);
        const foreground = buildAnsiColor(38, cell.fg, this.colorMode);
        const background = buildAnsiColor(48, cell.bg, this.colorMode);

        if (background !== activeBackground) {
          output += background;
          activeBackground = background;
        }

        if (cell.char !== " " && foreground !== activeForeground) {
          output += foreground;
          activeForeground = foreground;
        }

        output += cell.char;
      }

      output += RESET_TO_CANVAS;
      activeForeground = "";
      activeBackground = "";
      output += "\n";
    }

    if (this.showStatus) {
      const elapsed = formatElapsed(Math.floor(this.frameCount / this.fps));
      output += buildStatusLine(` BAES // ${this.title} // ${elapsed} // q to quit `, this.columns, this.colorMode);
    }

    safeWrite(output);
    this.frameCount += 1;
  }

  #cellFor(frame, x, y) {
    if (this.paletteMode === "c64") {
      return this.#c64CellFor(frame, x, y);
    }

    return this.#videoCellFor(frame, x, y);
  }

  #videoCellFor(frame, x, y) {
    const samples = [
      this.#rgbAt(frame, x, y),
      this.#rgbAt(frame, x + 1, y),
      this.#rgbAt(frame, x, y + 1),
      this.#rgbAt(frame, x + 1, y + 1)
    ];
    const bits = [1, 2, 4, 8];

    let seedA = 0;
    let seedB = 1;
    let maxDistance = -1;

    for (let left = 0; left < samples.length; left += 1) {
      for (let right = left + 1; right < samples.length; right += 1) {
        const distance = squaredDistance(samples[left], samples[right]);

        if (distance > maxDistance) {
          maxDistance = distance;
          seedA = left;
          seedB = right;
        }
      }
    }

    if (maxDistance < 196) {
      const color = boostColor(averageColor(samples));
      return {
        char: " ",
        fg: color,
        bg: color
      };
    }

    let assignments = samples.map((sample, index) => {
      if (index === seedA) {
        return 0;
      }

      if (index === seedB) {
        return 1;
      }

      return squaredDistance(sample, samples[seedA]) <= squaredDistance(sample, samples[seedB]) ? 0 : 1;
    });

    const refineAssignments = () => {
      const clusterA = [];
      const clusterB = [];

      for (let index = 0; index < samples.length; index += 1) {
        if (assignments[index] === 0) {
          clusterA.push(samples[index]);
        } else {
          clusterB.push(samples[index]);
        }
      }

      const averageA = averageColor(clusterA);
      const averageB = averageColor(clusterB);

      assignments = samples.map((sample) =>
        squaredDistance(sample, averageA) <= squaredDistance(sample, averageB) ? 0 : 1
      );
    };

    refineAssignments();
    refineAssignments();

    const clusterA = [];
    const clusterB = [];

    for (let index = 0; index < samples.length; index += 1) {
      if (assignments[index] === 0) {
        clusterA.push(samples[index]);
      } else {
        clusterB.push(samples[index]);
      }
    }

    if (clusterA.length === 0 || clusterB.length === 0) {
      const color = boostColor(averageColor(samples));
      return {
        char: " ",
        fg: color,
        bg: color
      };
    }

    const averageA = averageColor(clusterA);
    const averageB = averageColor(clusterB);

    let bgCluster = 0;
    let fgCluster = 1;

    if (
      clusterB.length > clusterA.length ||
      (clusterA.length === clusterB.length && luminance(averageB) < luminance(averageA))
    ) {
      bgCluster = 1;
      fgCluster = 0;
    }

    let mask = 0;

    for (let index = 0; index < assignments.length; index += 1) {
      if (assignments[index] === fgCluster) {
        mask |= bits[index];
      }
    }

    const fgColor = boostColor(fgCluster === 0 ? averageA : averageB);
    const bgColor = boostColor(bgCluster === 0 ? averageA : averageB);

    if (mask === 0) {
      return {
        char: " ",
        fg: bgColor,
        bg: bgColor
      };
    }

    return {
      char: QUADRANTS[mask],
      fg: fgColor,
      bg: bgColor
    };
  }

  #c64CellFor(frame, x, y) {
    const samples = [
      this.#paletteIndexAt(frame, x, y),
      this.#paletteIndexAt(frame, x + 1, y),
      this.#paletteIndexAt(frame, x, y + 1),
      this.#paletteIndexAt(frame, x + 1, y + 1)
    ];
    const counts = new Map();

    for (const sample of samples) {
      counts.set(sample, (counts.get(sample) || 0) + 1);
    }

    const ranked = [...counts.entries()].sort((left, right) => {
      if (right[1] !== left[1]) {
        return right[1] - left[1];
      }

      return left[0] - right[0];
    });

    const bg = ranked[0][0];
    const fg = ranked[1]?.[0] ?? bg;

    if (bg === fg) {
      const color = getPaletteColor(bg);
      return {
        char: " ",
        fg: color,
        bg: color
      };
    }

    let mask = 0;
    const bits = [1, 2, 4, 8];

    for (let index = 0; index < samples.length; index += 1) {
      const sample = samples[index];

      if (sample === fg) {
        mask |= bits[index];
        continue;
      }

      if (sample === bg) {
        continue;
      }

      const fgDistance = getPaletteDistance(sample, fg);
      const bgDistance = getPaletteDistance(sample, bg);

      if (fgDistance <= bgDistance) {
        mask |= bits[index];
      }
    }

    return {
      char: QUADRANTS[mask],
      fg: getPaletteColor(fg),
      bg: getPaletteColor(bg)
    };
  }

  #paletteIndexAt(frame, x, y) {
    const [r, g, b] = this.#rgbAt(frame, x, y);
    return quantizeToPalette(r, g, b);
  }

  #rgbAt(frame, x, y) {
    const offset = ((y * this.pixelWidth) + x) * 3;
    return [frame[offset], frame[offset + 1], frame[offset + 2]];
  }
}
