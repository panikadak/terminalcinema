#!/usr/bin/env node

import { formatCanvasTextBlock, main } from "../src/cli.js";

main().catch((error) => {
  const message = error?.message || String(error);
  process.stderr.write(formatCanvasTextBlock(`terminalcinema: ${message}\n`));
  process.exitCode = 1;
});
