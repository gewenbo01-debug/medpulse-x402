import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { PAY_TO_ADDRESS } from "../src/config.js";
import {
  computeNpiCheckDigit,
  isValidNpiNumber,
  validateFdaParams,
  validateNpiParams,
  validateTrialsParams,
} from "../src/medEngine.js";
import { routeRequest } from "../src/router.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  inspectStablecoinLogs,
  issueKitToken,
  verifyKitToken,
} from "../src/txVerifier.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("CMS NPI 80840 Luhn validation and parameter validators handle edge cases", () => {
  assert.equal(computeNpiCheckDigit("100300012"), "6");
  assert.equal(isValidNpiNumber("1003000126"), true);
  assert.equal(isValidNpiNumber("1497758668"), true);
  assert.equal(isValidNpiNumber("1003000127"), false);
  assert.equal(isValidNpiNumber("12345"), false);

  assert.equal(validateNpiParams({ number: "1003000126", state: "MD", limit: 5 }).ok, true);
  assert.equal(validateNpiParams({ number: "1003000127" }).ok, false);
  assert.equal(validateNpiParams({ state: "CAL" }).ok, false);
  assert.equal(validateNpiParams({ limit: 50 }).ok, false);

  assert.equal(validateFdaParams({ drug: "ozempic", mode: "all", classification: "Class II", limit: 5 }).ok, true);
  assert.equal(validateFdaParams({ mode: "unknown" }).ok, false);
  assert.equal(validateFdaParams({ classification: "Class X" }).ok, false);

  assert.equal(validateTrialsParams({ condition: "obesity", status: "RECRUITING", limit: 5 }).ok, true);
  assert.equal(validateTrialsParams({ status: "BOGUS" }).ok, false);
  assert.equal(validateTrialsParams({ limit: 100 }).ok, false);
});

test("txVerifier ZIP builders, HMAC tokens, and Arbitrum USDT verification work", () => {
  const proZip = buildZipBuffer();
  assert.equal(proZip.readUInt32LE(0), 0x04034b50);
  const sampleZip = buildSampleZipBuffer();
  assert.equal(sampleZip.readUInt32LE(0), 0x04034b50);

  const tok = issueKitToken({ payer: "0xabc", chain: "arbitrum", tokenSymbol: "USDT", txHash: "0x1", amountUsd: 19 });
  assert.equal(verifyKitToken(tok).valid, true);
  assert.equal(verifyKitToken(`${tok}x`).valid, false);

  const transferTopic = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
  const logs = [
    {
      address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
      topics: [
        transferTopic,
        "0x0000000000000000000000001111111111111111111111111111111111111111",
        `0x000000000000000000000000${PAY_TO_ADDRESS.slice(2).toLowerCase()}`,
      ],
      data: "0x" + (19_000_000).toString(16).padStart(64, "0"),
    },
  ];
  const res = inspectStablecoinLogs({ chainKey: "arbitrum", logs });
  assert.equal(res.matched, true);
  assert.equal(res.tokenSymbol, "USDT");
  assert.equal(res.amountUsd, 19);
});

test("HTTP router serves HTML/discovery/402-first/MCP endpoints cleanly", async () => {
  const srv = http.createServer((req, res) => routeRequest(req, res));
  await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const { port } = srv.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    for (const p of [
      "/",
      "/report",
      "/report?mode=fda",
      "/report?mode=trials",
      "/badge.svg",
      "/icon.svg",
      "/sitemap.xml",
      "/robots.txt",
      "/llms.txt",
      "/.well-known/x402.json",
      "/.well-known/mcp.json",
      "/openapi.json",
      "/api/health",
      "/api/sample/npi",
      "/api/sample/fda",
      "/api/sample/trials",
      "/api/kit-manifest",
      "/api/sample-kit",
      "/guides/us-nppes-npi-provider-lookup-api-x402",
    ]) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 200, `GET ${p} failed with ${r.status}`);
      const h = await fetch(`${base}${p}`, { method: "HEAD" });
      assert.equal(h.status, 200, `HEAD ${p} failed with ${h.status}`);
    }

    for (const paid of ["/api/med/npi", "/api/med/fda", "/api/med/trials"]) {
      const r = await fetch(`${base}${paid}`);
      assert.equal(r.status, 402, `Expected 402 on ${paid}`);
      assert.ok(r.headers.get("payment-required"), `Missing PAYMENT-REQUIRED on ${paid}`);
      const body = await r.json();
      assert.equal(body.x402Version, 2);
      assert.ok(body.extensions?.bazaar?.discoverable);
    }

    const previewFdaBad = await fetch(`${base}/api/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "fda", fdaMode: "bogus" }),
    });
    assert.equal(previewFdaBad.status, 400);

    const previewNpiBad = await fetch(`${base}/api/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "npi", number: "1003000127" }),
    });
    assert.equal(previewNpiBad.status, 400);

    const mcpList = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(mcpList.status, 200);
    const listJson = await mcpList.json();
    assert.equal(listJson.result.tools.length, 6);
    assert.ok(listJson.result.tools.every((t) => t.annotations?.readOnlyHint === true));

    const mcpCall = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "search_us_npi_providers", arguments: { sample: true } },
      }),
    });
    assert.equal(mcpCall.status, 200);
    const callJson = await mcpCall.json();
    const parsed = JSON.parse(callJson.result.content[0].text);
    assert.equal(parsed.ok, true);
    assert.ok(parsed.auditReceipt);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test("CLI --stdio MCP and --sample work deterministically", async () => {
  const cliPath = path.resolve(__dirname, "..", "bin", "cli.mjs");
  const child = spawn(process.execPath, [cliPath, "--stdio"], { stdio: ["pipe", "pipe", "pipe"] });
  const lines = [];
  child.stdout.on("data", (d) => lines.push(d.toString("utf8")));

  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 10, method: "initialize" }) + "\n");
  child.stdin.write(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "lookup_openfda_drug_safety", arguments: { sample: true } },
    }) + "\n"
  );
  child.stdin.end();

  await new Promise((resolve) => child.on("close", resolve));
  const combined = lines.join("").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(combined.length, 2);
  assert.equal(combined[0].result.serverInfo.name, "medpulse-x402");
  const fda = JSON.parse(combined[1].result.content[0].text);
  assert.equal(fda.ok, true);
  assert.ok(fda.topAdverseReactions.length >= 3);
});
