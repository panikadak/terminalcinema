# terminalcinema

`npx terminalcinema` opens a small terminal film selector, then streams the selected YouTube video straight into the terminal as a PETSCII mosaic with colors sampled from the video itself.

## Quick start

```bash
npx terminalcinema
```

Available films:

- `Vitalik: An Ethereum Story`
- `Metropolis (1927)`

Direct commands:

```bash
npx terminalcinema ethereum
npx terminalcinema metropolis
```

Controls:

- `q` quits playback
- `Ctrl+C` quits playback

Audio:

- audio playback is on by default
- on macOS it uses the bundled `ffmpeg` binary with `AudioToolbox`
- on Linux and Windows it falls back to `ffplay` when available
- use `--mute` if you want silent playback

## Options

```bash
npx terminalcinema --duration 45 --hold
npx terminalcinema --audio-delay-ms 1400
npx terminalcinema ethereum --palette c64
```

- `--fps <number>` sets target frame rate
- `--mute` disables audio playback
- `--audio-delay-ms <n>` delays video start to line up with late-starting audio; default is backend-dependent
- `--duration <secs>` stops after N seconds
- `--hold` waits for a keypress before restoring the terminal
- `--palette <video|c64>` switches between video-aligned color and the older C64 palette
- `--width <cols>` forces render width in terminal columns
- `--height <rows>` forces render height in terminal rows
- `--no-status` hides the bottom status bar
- `--no-intro` skips the `$BAES` startup splash
- `--intro-only` shows the `$BAES` startup splash and exits after a keypress

## Extra command

There is also a generic fallback if you want to test a different public YouTube URL:

```bash
npx terminalcinema play <youtube-url>
```

## Packaging notes

The first install fetches two binaries:

- `yt-dlp` for YouTube extraction
- `ffmpeg` via `ffmpeg-static` for frame decoding

After that, the `terminalcinema` CLI streams the video through `yt-dlp`, pipes it into `ffmpeg`, and renders each frame into PETSCII blocks with either video-sampled ANSI color or a C64 fallback palette.

## Publishing

The package is configured for direct public publish. Publish with:

```bash
npm publish
```

Since `publishConfig.access` is already set to `public`, you do not need to add `--access=public` every time.
