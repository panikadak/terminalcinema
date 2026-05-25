function buildRelease(platform, downloadName, { requiresPython = false, minPythonVersion = null } = {}) {
  return {
    binaryName: platform === "win32" ? "yt-dlp.exe" : "yt-dlp",
    downloadName,
    downloadUrl: `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${downloadName}`,
    requiresPython,
    minPythonVersion
  };
}

function getLinuxLibc(report = process.report?.getReport?.()) {
  const glibcVersion = report?.header?.glibcVersionRuntime;
  return glibcVersion ? "glibc" : "musl";
}

export function resolveYtDlpRelease({
  platform = process.platform,
  arch = process.arch,
  libc
} = {}) {
  if (platform === "win32") {
    return buildRelease(platform, "yt-dlp.exe");
  }

  if (platform === "darwin") {
    return buildRelease(platform, "yt-dlp_macos");
  }

  if (platform === "linux") {
    const resolvedLibc = libc || getLinuxLibc();

    if (arch === "x64") {
      return buildRelease(platform, resolvedLibc === "glibc" ? "yt-dlp_linux" : "yt-dlp_musllinux");
    }

    if (arch === "arm64") {
      return buildRelease(
        platform,
        resolvedLibc === "glibc" ? "yt-dlp_linux_aarch64" : "yt-dlp_musllinux_aarch64"
      );
    }
  }

  return buildRelease(platform, "yt-dlp", {
    requiresPython: true,
    minPythonVersion: "3.10"
  });
}
