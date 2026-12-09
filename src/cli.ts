#!/usr/bin/env node

import { runCli } from './command.ts';
import { generateResume } from './generate.ts';

process.exitCode = await runCli(process.argv.slice(2), {
  stdout: console.log,
  stderr: console.error,
}, generateResume);
