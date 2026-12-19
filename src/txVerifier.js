/**
 * 5-Chain EVM USDC/USDT Transfer Verifier + HMAC-SHA256 Kit Token + Pure-Node ZIP Builder.
 */

import crypto from "node:crypto";
import { EVM_PAYMENT_CHAINS, LICENSE_SIGNING_SECRET, PAY_TO_ADDRESS, PRICING } from "./config.js";
import { buildMedPulseKitFiles, buildSampleKitFiles } from "./kitFiles.js";

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBuffer(files = buildMedPulseKitFiles(), rootDir = "medpulse-data-kit/") {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(`${rootDir}${file.name}`, "utf8");
    const dataBuf = Buffer.from(file.content, "utf8");
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5421, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, dataBuf);
    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export function buildSampleZipBuffer() {
  return buildZipBuffer(buildSampleKitFiles(), "medpulse-sample-kit/");
}

export function getKitManifest() {
  const files = buildMedPulseKitFiles();
  return {
    product: "MedPulse Data Kit v1.0",
    priceUsd: PRICING.kitUsd,
    filesCount: files.length,
    totalBytes: files.reduce((acc, f) => acc + Buffer.byteLength(f.content, "utf8"), 0),
    files: files.map((f) => ({ name: f.name, bytes: Buffer.byteLength(f.content, "utf8") })),
  };
}

export function issueKitToken({ payer, chain, tokenSymbol, txHash, amountUsd }) {
  const payload = Buffer.from(
    JSON.stringify({
      sku: "medpulse-data-kit-v1.0",
      payer,
      chain,
      tokenSymbol,
      txHash,
      amountUsd,
      issuedAt: Date.now(),
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyKitToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return { valid: false, reason: "Malformed kit token." };
  const [payload, sig] = parts;
  const expected = crypto.createHmac("sha256", LICENSE_SIGNING_SECRET).update(payload).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return { valid: false, reason: "Invalid kit token signature." };
  }
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return { valid: true, data };
  } catch {
    return { valid: false, reason: "Corrupted kit token payload." };
  }
}

export function inspectStablecoinLogs({ chainKey, logs = [] }) {
  const chain = EVM_PAYMENT_CHAINS[chainKey];
  if (!chain) return { matched: false, reason: "Unsupported chain" };
  const payToNorm = PAY_TO_ADDRESS.toLowerCase();

  for (const log of logs) {
    if (!Array.isArray(log.topics) || log.topics.length < 3) continue;
    if (String(log.topics[0]).toLowerCase() !== TRANSFER_TOPIC) continue;
    const toAddr = `0x${String(log.topics[2]).slice(-40).toLowerCase()}`;
    if (toAddr !== payToNorm) continue;

    const contract = String(log.address || "").toLowerCase();
    for (const [symbol, meta] of Object.entries(chain.tokens)) {
      if (meta.address.toLowerCase() !== contract) continue;
      const rawAtomic = BigInt(log.data || "0x0");
      const amountUsd = Number(rawAtomic) / 10 ** meta.decimals;
      const fromAddr = `0x${String(log.topics[1]).slice(-40).toLowerCase()}`;
      return {
        matched: true,
        chainKey,
        tokenSymbol: symbol,
        rawAtomic: rawAtomic.toString(),
        amountUsd,
        payer: fromAddr,
      };
    }
  }
  return { matched: false, reason: "No matching USDC/USDT Transfer to gewenbo.eth found in tx logs." };
}

async function fetchRpcReceipt(rpcUrls, txHash) {
  let lastErr = "RPC unavailable";
  for (const url of rpcUrls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getTransactionReceipt", params: [txHash] }),
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json.result) return json.result;
    } catch (err) {
      lastErr = err.message;
    }
  }
  throw new Error(lastErr);
}

export async function verifyOnChainStablecoinOrder({ chain = "base", txHash }) {
  const chainKey = String(chain || "base").toLowerCase();
  const chainCfg = EVM_PAYMENT_CHAINS[chainKey];
  if (!chainCfg) {
    return { ok: false, status: 400, error: `Unsupported chain: ${chain}` };
  }
  const cleanHash = String(txHash || "").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(cleanHash)) {
    return { ok: false, status: 400, error: "Invalid EVM transaction hash (expected 0x + 64 hex chars)." };
  }

  let receipt;
  try {
    receipt = await fetchRpcReceipt(chainCfg.rpcUrls, cleanHash);
  } catch (err) {
    return { ok: false, status: 502, error: `RPC receipt lookup failed: ${err.message}` };
  }

  if (receipt.status !== "0x1") {
    return { ok: false, status: 400, error: "Transaction failed or reverted on-chain." };
  }

  const matched = inspectStablecoinLogs({ chainKey, logs: receipt.logs || [] });
  if (!matched.matched) {
    return { ok: false, status: 402, error: matched.reason };
  }
  if (matched.amountUsd < PRICING.kitUsd) {
    return {
      ok: false,
      status: 402,
      error: `Transfer amount $${matched.amountUsd} is below required $${PRICING.kitUsd} USD.`,
    };
  }

  const token = issueKitToken({
    payer: matched.payer,
    chain: chainKey,
    tokenSymbol: matched.tokenSymbol,
    txHash: cleanHash,
    amountUsd: matched.amountUsd,
  });

  return {
    ok: true,
    status: 200,
    chain: chainCfg.name,
    tokenSymbol: matched.tokenSymbol,
    amountUsd: matched.amountUsd,
    txHash: cleanHash,
    explorerUrl: `${chainCfg.explorer}${cleanHash}`,
    downloadUrl: `/api/download-kit?token=${encodeURIComponent(token)}`,
  };
}
