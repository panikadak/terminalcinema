# Terminal Cinema

![Terminal Cinema](https://terminalcinema.baes.so/assets/og.png)

Terminal Cinema is an open-source Node.js CLI that turns your terminal into a tiny BAES theater.

Run one command, pick a film from a live catalog, and watch a YouTube video stream as a colorful PETSCII-style terminal mosaic with audio. It is a command-line video player, ASCII cinema app, and customizable Supabase-powered film catalog in one npm package.

```bash
npx terminalcinema
```

No app store. No browser tab. No setup screen. Just a terminal, a film list, and moving ASCII light.

## What Is It?

Terminal Cinema is a CLI for watching public YouTube films directly inside a terminal. It uses `yt-dlp` and `ffmpeg` to stream video, renders frames as PETSCII-style text art, and can read its film menu from the hosted BAES catalog or your own Supabase table.

Use it as:

- a terminal video player
- an ASCII/PETSCII YouTube player
- a command-line cinema experiment
- a forkable CLI app with a custom Supabase film catalog
- a BAES-themed npm package for terminal entertainment

## Features

- Live BAES film catalog powered by Supabase
- Built-in fallback catalog when the hosted catalog is unreachable
- Custom Supabase catalog support for forks and local installs
- Interactive full-screen film selector
- Direct film slug playback
- Direct public YouTube URL playback
- PETSCII-style quadrant rendering
- Video-sampled color mode and C64-inspired palette mode
- Truecolor terminal output with ANSI-256 fallback
- Audio playback when a local audio backend is available
- Auto frame-rate selection based on terminal size
- Manual FPS, duration, width, height, palette, intro, and status controls
- Platform-aware `yt-dlp` download during install

## Quick Start

```bash
npx terminalcinema
```

Terminal Cinema opens with the `$BAES` startup splash and then shows the film selector. Choose a film with number keys, arrow keys, or enter.

## By Bario Entertainment System

Terminal Cinema is brought to you by Bario Entertainment System.

BAES contract: `0xa9F6d9EcA1F803854A13CECad0f21d43e007DB07`

Bario Entertainment System is the onchain entertainment layer of Base: a culture and product ecosystem for players, creators, collectors, games, digital cartridges, AI experiments, and community-owned worlds. BAES explores what entertainment can become when it is built in public, owned by its participants, and shared across the internet.

Terminal Cinema is one of those experiments: classic and culture-defining films reimagined for the command line.

## Commands

Open the interactive selector:

```bash
npx terminalcinema
```

Play a film by slug:

```bash
npx terminalcinema ethereum
npx terminalcinema metropolis
npx terminalcinema plan-9-from-outer-space-1959
```

Play a public YouTube URL directly:

```bash
npx terminalcinema play "https://www.youtube.com/watch?v=T4QiSilstV0"
```

Show help:

```bash
npx terminalcinema --help
```

## Controls

| Key | Action |
| --- | --- |
| `1-9` | Select a visible film from the menu |
| `up` / `down` | Move through the film menu |
| `enter` | Start the selected film |
| `q` | Quit the menu or playback |
| `Ctrl+C` | Quit |

## Options

| Option | Description |
| --- | --- |
| `--mute` | Disable audio playback |
| `--audio-delay-ms <n>` | Delay video start to match audio startup |
| `--fps <number\|auto>` | Set a fixed frame rate, or use auto sizing |
| `--duration <secs>` | Stop playback after a fixed number of seconds |
| `--hold` | Keep the final frame on screen until a keypress |
| `--palette <video\|c64>` | Use video-sampled colors or a C64-inspired palette |
| `--width <cols>` | Force render width in terminal columns |
| `--height <rows>` | Force render height in terminal rows |
| `--no-status` | Hide the bottom playback status bar |
| `--no-intro` | Skip the `$BAES` startup splash |
| `--intro-only` | Show the startup splash and exit |
| `--help` | Show command help |

Examples:

```bash
npx terminalcinema --mute
npx terminalcinema --fps auto
npx terminalcinema --fps 16
npx terminalcinema --palette c64
npx terminalcinema --duration 45 --hold
npx terminalcinema ethereum --width 100 --height 36 --no-status
```

## Film Catalog

By default, Terminal Cinema reads from the hosted BAES Supabase catalog. The CLI requests enabled films from `terminalcinema_films`, sorts them by `position` and `name`, and displays them in the selector.

Each catalog row uses this shape:

| Column | Purpose |
| --- | --- |
| `slug` | Command-friendly film id, such as `metropolis` |
| `name` | Human-readable title shown in the menu |
| `url` | Public YouTube URL |
| `position` | Sort order |
| `enabled` | Whether anonymous catalog reads should include the film |

If the live catalog times out, returns invalid data, has no enabled films, or cannot be reached, Terminal Cinema uses the built-in fallback list bundled with the package.

## Custom Supabase Catalog

Forks and local installs can point Terminal Cinema at their own Supabase project without changing the player code.

1. Create a Supabase project.
2. Run `supabase/terminalcinema_films.sql` in the Supabase SQL editor.
3. Set the environment variables from `.env.example`.
4. Add, remove, disable, or reorder rows in `terminalcinema_films`.
5. Run `npx terminalcinema`.

```bash
export TERMINALCINEMA_SUPABASE_URL="https://your-project.supabase.co"
export TERMINALCINEMA_SUPABASE_PUBLIC_KEY="your-publishable-key"
export TERMINALCINEMA_SUPABASE_TABLE="terminalcinema_films"

npx terminalcinema
```

The SQL file creates the table, enables row-level security, grants anonymous read access, and adds a public read policy that only exposes rows where `enabled = true`.

Terminal Cinema does not auto-load `.env` files. Export the variables in your shell, inject them through your process manager, or edit `src/supabase-config.js` in your fork if you want your fork to ship with a different default catalog.

## Environment Variables

| Variable | Description |
| --- | --- |
| `TERMINALCINEMA_SUPABASE_URL` | Supabase project URL for a custom catalog |
| `TERMINALCINEMA_SUPABASE_PUBLIC_KEY` | Publishable Supabase anon/public key |
| `TERMINALCINEMA_SUPABASE_TABLE` | Catalog table name, default `terminalcinema_films` |
| `TERMINALCINEMA_VENDOR_DIR` | Install-time override for where `yt-dlp` is downloaded |
| `FFMPEG_PATH` | Runtime override for the ffmpeg binary |
| `FFPLAY_PATH` | Runtime override for the ffplay audio backend |

## Installation Notes

Terminal Cinema requires Node.js `18.12` or newer and a real TTY terminal for playback.

On install, the package downloads the right `yt-dlp` binary for the current platform:

- macOS: `yt-dlp_macos`
- Windows: `yt-dlp.exe`
- Linux x64 and arm64: glibc or musl builds when available
- Other platforms: Python-based `yt-dlp` fallback, requiring Python 3.10+

Video decoding uses `ffmpeg-static` by default. Audio uses AudioToolbox on macOS when available, otherwise `ffplay` when available. Use `--mute` for silent playback.

## Development

Clone the repo and install dependencies:

```bash
npm install
```

Run the local CLI:

```bash
node bin/terminalcinema.js
node bin/terminalcinema.js ethereum
node bin/terminalcinema.js play "https://www.youtube.com/watch?v=T4QiSilstV0"
```

Check what would be published to npm:

```bash
npm pack --dry-run
```

The npm package includes the CLI, source files, `.env.example`, and `supabase/terminalcinema_films.sql`.

## Troubleshooting

If `yt-dlp` is missing, run `npm install` again so the postinstall script can fetch it.

If playback says it needs a real TTY, run Terminal Cinema in an interactive terminal instead of piping it through another process.

If audio is late, try `--audio-delay-ms <n>`. If audio is not needed, use `--mute`.

If your custom Supabase catalog is not showing up, confirm that the env vars are exported in the same shell, the public key is valid, RLS is enabled with the included read policy, and the rows have `enabled = true`.

## License

[MIT](LICENSE)
