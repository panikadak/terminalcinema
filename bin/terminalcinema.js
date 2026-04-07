#!/usr/bin/env node

import { main } from "../src/cli.js";

main().catch((error) => {
  const message = error?.message || String(error);
  process.stderr.write(`terminalcinema: ${message}\n`);
  process.exitCode = 1;
});
