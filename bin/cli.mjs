#!/usr/bin/env node
/**
 * MedPulse x402 CLI & local stdio MCP server.
 */

import readline from "node:readline";
import { CANONICAL_URL, DEFAULT_CONDITION, DEFAULT_DRUG, DEFAULT_NPI } from "../src/config.js";
import { handleMcpRequest } from "../src/mcp.js";
import {
  getSampleFda,
  getSampleNpi,
  getSampleTrials,
  runFdaLookup,
  runNpiLookup,
  runTrialsLookup,
} from "../src/medEngine.js";

function runStdioMcp() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rpc = JSON.parse(trimmed);
      const res = await handleMcpRequest(rpc, { baseUrl: CANONICAL_URL, headers: {} });
      if (res !== null) process.stdout.write(`${JSON.stringify(res)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } })}\n`
      );
    }
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--stdio")) {
    runStdioMcp();
    return;
  }

  if (args.includes("--sample")) {
    console.log(
      JSON.stringify(
        {
          npi: getSampleNpi(),
          fda: getSampleFda(),
          trials: getSampleTrials(),
        },
        null,
        2
      )
    );
    return;
  }

  const npiIdx = args.indexOf("--npi");
  if (npiIdx >= 0) {
    const arg1 = args[npiIdx + 1] && !args[npiIdx + 1].startsWith("--") ? args[npiIdx + 1] : DEFAULT_NPI;
    const arg2 = args[npiIdx + 2] && !args[npiIdx + 2].startsWith("--") ? args[npiIdx + 2] : "";
    const payload = /^\d{10}$/.test(arg1)
      ? { number: arg1 }
      : { taxonomy: arg1, state: /^[A-Za-z]{2}$/.test(arg2) ? arg2.toUpperCase() : "CA", limit: 3 };
    console.log(JSON.stringify(await runNpiLookup(payload), null, 2));
    return;
  }

  const fdaIdx = args.indexOf("--fda");
  if (fdaIdx >= 0) {
    const drug = args[fdaIdx + 1] && !args[fdaIdx + 1].startsWith("--") ? args[fdaIdx + 1] : DEFAULT_DRUG;
    const mode = args[fdaIdx + 2] && !args[fdaIdx + 2].startsWith("--") ? args[fdaIdx + 2] : "all";
    console.log(JSON.stringify(await runFdaLookup({ drug, mode, limit: 3 }), null, 2));
    return;
  }

  const triIdx = args.indexOf("--trials");
  if (triIdx >= 0) {
    const condition = args[triIdx + 1] && !args[triIdx + 1].startsWith("--") ? args[triIdx + 1] : DEFAULT_CONDITION;
    const intervention = args[triIdx + 2] && !args[triIdx + 2].startsWith("--") ? args[triIdx + 2] : "";
    console.log(JSON.stringify(await runTrialsLookup({ condition, intervention, limit: 3 }), null, 2));
    return;
  }

  console.log(`MedPulse x402 CLI (${CANONICAL_URL})
Usage:
  medpulse-x402 --sample
  medpulse-x402 --npi [10-digit-npi | taxonomy] [state]
  medpulse-x402 --fda [drug-name] [all|label|recalls|events]
  medpulse-x402 --trials [condition] [intervention]
  medpulse-x402 --stdio`);
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exit(1);
});
