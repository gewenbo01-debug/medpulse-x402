/**
 * Shared HTTP router for Aliyun FC Gateway, Vercel Serverless (api/index.js), and local Node server (server.js).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CANONICAL_URL,
  DEFAULT_CONDITION,
  DEFAULT_DRUG,
  DEFAULT_NPI,
  DEFAULT_STATE,
  DEFAULT_TAXONOMY,
  MED_GUIDES,
  PAY_TO_ADDRESS,
  PRICING,
  SAMPLE_NPIS,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { buildLlmsTxt, buildMcpManifest, buildOpenApiSpec, buildX402Catalog } from "./discovery.js";
import { MCP_TOOLS, handleMcpRequest } from "./mcp.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "./txVerifier.js";
import {
  getSampleFda,
  getSampleNpi,
  getSampleTrials,
  runFdaLookup,
  runNpiLookup,
  runTrialsLookup,
  validateFdaParams,
  validateNpiParams,
  validateTrialsParams,
} from "./medEngine.js";
import {
  buildCompactPaymentHeader,
  buildPaymentRequiredBody,
  encodeBase64Json,
  extractPaymentHeader,
  verifyAndSettleX402,
} from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendRaw(req, res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, corsHeaders(headers));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  sendRaw(req, res, statusCode, JSON.stringify(data, null, 2), {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
}

function sendHtml(req, res, statusCode, html) {
  sendRaw(req, res, statusCode, html, {
    "Content-Type": "text/html; charset=utf-8",
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (host.includes("med.psyverse.fun")) return CANONICAL_URL;
  if (!host) return CANONICAL_URL;
  const proto =
    req.headers["x-forwarded-proto"] ||
    (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function handlePaidX402Route({
  req,
  res,
  baseUrl,
  amountAtomic,
  description,
  bazaarMeta,
  validateInput,
  runner,
}) {
  const resourceUrl = `${baseUrl}${new URL(req.url, baseUrl).pathname}`;
  const paymentPayload = extractPaymentHeader(req.headers);

  if (!paymentPayload) {
    const body = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta });
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const inputError = validateInput ? validateInput() : null;
  if (inputError) {
    return sendJson(req, res, 400, { error: inputError });
  }

  let settled;
  try {
    settled = await verifyAndSettleX402({
      paymentPayload,
      amountAtomic,
      resourceUrl,
      description,
    });
  } catch (err) {
    return sendJson(req, res, 400, { error: err?.message || "Invalid request parameters" });
  }

  if (!settled.ok) {
    const body = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
      verificationFailedReason: settled.reason,
    };
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED":
        encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const result = await runner();
  const receiptHeader = encodeBase64Json({
    success: true,
    payer: settled.payer,
    settlement: settled.settlement,
  });

  return sendJson(
    req,
    res,
    200,
    { ...result, x402_settlement: settled.settlement },
    { "PAYMENT-RESPONSE": receiptHeader, "X-PAYMENT-RESPONSE": receiptHeader }
  );
}

export async function routeRequest(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  const baseUrl = getBaseUrl(req);
  const parsedUrl = new URL(req.url, baseUrl);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
      return sendHtml(req, res, 200, renderHomePage(baseUrl));
    }

    if (pathname.startsWith("/guides/") && (req.method === "GET" || req.method === "HEAD")) {
      const slug = pathname.replace("/guides/", "").replace(/\/$/, "");
      const guide = MED_GUIDES.find((g) => g.slug === slug);
      if (!guide) return sendJson(req, res, 404, { error: "Guide not found" });
      return sendHtml(req, res, 200, renderGuidePage(guide, baseUrl));
    }

    if (pathname === "/report" && (req.method === "GET" || req.method === "HEAD")) {
      const mode = parsedUrl.searchParams.get("mode") || "npi";
      const sample =
        mode === "fda" ? getSampleFda() : mode === "trials" ? getSampleTrials() : getSampleNpi();
      return sendHtml(req, res, 200, renderReportPage(sample, baseUrl));
    }

    if (pathname === "/badge.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const status = parsedUrl.searchParams.get("status") || "NPI & FDA x402";
      return sendRaw(req, res, 200, renderBadgeSvg("MedPulse", status), {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      });
    }

    if ((pathname === "/icon.svg" || pathname === "/favicon.ico") && (req.method === "GET" || req.method === "HEAD")) {
      const svgPath = path.join(PUBLIC_DIR, "icon.svg");
      const content = fs.existsSync(svgPath) ? fs.readFileSync(svgPath) : "<svg xmlns='http://www.w3.org/2000/svg'/>";
      return sendRaw(req, res, 200, content, { "Content-Type": "image/svg+xml; charset=utf-8" });
    }

    if (pathname === "/og.png" && (req.method === "GET" || req.method === "HEAD")) {
      const ogPath = path.join(PUBLIC_DIR, "og.png");
      if (!fs.existsSync(ogPath)) return sendJson(req, res, 404, { error: "og.png not generated yet" });
      return sendRaw(req, res, 200, fs.readFileSync(ogPath), {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
      });
    }

    if (pathname === "/logo-400.png" && (req.method === "GET" || req.method === "HEAD")) {
      const logoPath = path.join(PUBLIC_DIR, "logo-400.png");
      if (!fs.existsSync(logoPath)) return sendJson(req, res, 404, { error: "logo-400.png not generated yet" });
      return sendRaw(req, res, 200, fs.readFileSync(logoPath), {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
      });
    }

    if (pathname === "/robots.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`, {
        "Content-Type": "text/plain; charset=utf-8",
      });
    }

    if (pathname === "/sitemap.xml" && (req.method === "GET" || req.method === "HEAD")) {
      const urls = [`${baseUrl}/`, `${baseUrl}/report`, ...MED_GUIDES.map((g) => `${baseUrl}/guides/${g.slug}`)];
      const xml =
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n") +
        `\n</urlset>\n`;
      return sendRaw(req, res, 200, xml, { "Content-Type": "application/xml; charset=utf-8" });
    }

    if (pathname === "/llms.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, buildLlmsTxt(baseUrl), { "Content-Type": "text/plain; charset=utf-8" });
    }

    if (
      (pathname === "/.well-known/x402" || pathname === "/.well-known/x402.json") &&
      (req.method === "GET" || req.method === "HEAD")
    ) {
      return sendJson(req, res, 200, buildX402Catalog(baseUrl));
    }

    if (pathname === "/.well-known/mcp.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildMcpManifest(baseUrl));
    }

    if (pathname === "/openapi.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildOpenApiSpec(baseUrl));
    }

    if (pathname === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        ok: true,
        service: SERVICE_ID,
        name: SERVICE_NAME,
        version: SERVICE_VERSION,
        canonicalUrl: baseUrl,
        payTo: PAY_TO_ADDRESS,
        network: "eip155:8453",
        mcpTools: MCP_TOOLS.length,
        sampleNpis: SAMPLE_NPIS.length,
        paidEndpoints: [
          { path: "/api/med/npi", usd: 0.002 },
          { path: "/api/med/fda", usd: 0.002 },
          { path: "/api/med/trials", usd: 0.003 },
        ],
      });
    }

    if (pathname === "/api/sample/npi" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleNpi());
    }
    if (pathname === "/api/sample/fda" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleFda());
    }
    if (pathname === "/api/sample/trials" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleTrials());
    }

    if (pathname === "/api/kit-manifest" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getKitManifest());
    }

    if (pathname === "/api/sample-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const zip = buildSampleZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="medpulse-sample-kit.zip"',
      });
    }

    if (pathname === "/api/preview" && req.method === "POST") {
      const body = await readJsonBody(req);
      const mode = body.mode || "npi";
      if (mode === "fda") {
        const fdaParams = { ...body, mode: body.fdaMode || "all" };
        const chk = validateFdaParams(fdaParams);
        if (!chk.ok) return sendJson(req, res, 400, { error: chk.error });
        return sendJson(req, res, 200, await runFdaLookup(fdaParams));
      }
      if (mode === "trials") {
        const chk = validateTrialsParams(body);
        if (!chk.ok) return sendJson(req, res, 400, { error: chk.error });
        return sendJson(req, res, 200, await runTrialsLookup(body));
      }
      const chk = validateNpiParams(body);
      if (!chk.ok) return sendJson(req, res, 400, { error: chk.error });
      return sendJson(req, res, 200, await runNpiLookup(body));
    }

    if (pathname === "/api/verify-tx" && req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await verifyOnChainStablecoinOrder({ chain: body.chain, txHash: body.txHash });
      return sendJson(req, res, result.status || 200, result);
    }

    if (pathname === "/api/download-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const token = parsedUrl.searchParams.get("token") || "";
      const verified = verifyKitToken(token);
      if (!verified.valid) return sendJson(req, res, 403, { error: verified.reason });
      const zip = buildZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="medpulse-data-kit-v1.0.zip"',
      });
    }

    // Paid x402 route 1: /api/med/npi ($0.002 Base USDC)
    if (pathname === "/api/med/npi" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const params =
        req.method === "POST"
          ? await readJsonBody(req)
          : {
              number: parsedUrl.searchParams.get("number") || "",
              taxonomy: parsedUrl.searchParams.get("taxonomy") || "",
              state: parsedUrl.searchParams.get("state") || "",
              city: parsedUrl.searchParams.get("city") || "",
              name: parsedUrl.searchParams.get("name") || "",
              limit: parsedUrl.searchParams.get("limit") ? Number(parsedUrl.searchParams.get("limit")) : 5,
            };
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.npiAtomic,
        description:
          "Zero-key US CMS NPPES v2.1 Healthcare Provider & Dental Lookup with ISO/IEC 7812 Luhn 80840 validation ($0.002 Base USDC)",
        bazaarMeta: {
          method: req.method === "POST" ? "POST" : "GET",
          queryParams: { number: DEFAULT_NPI, taxonomy: DEFAULT_TAXONOMY, state: DEFAULT_STATE, limit: "5" },
          bodyParams: { number: DEFAULT_NPI, taxonomy: DEFAULT_TAXONOMY, state: DEFAULT_STATE, limit: 5 },
          outputExample: getSampleNpi(),
        },
        validateInput: () => {
          const chk = validateNpiParams(params);
          return chk.ok ? null : chk.error;
        },
        runner: () => runNpiLookup(params),
      });
    }

    // Paid x402 route 2: /api/med/fda ($0.002 Base USDC)
    if (pathname === "/api/med/fda" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const params =
        req.method === "POST"
          ? await readJsonBody(req)
          : {
              drug: parsedUrl.searchParams.get("drug") || DEFAULT_DRUG,
              mode: parsedUrl.searchParams.get("mode") || "all",
              classification: parsedUrl.searchParams.get("classification") || "",
              limit: parsedUrl.searchParams.get("limit") ? Number(parsedUrl.searchParams.get("limit")) : 5,
            };
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.fdaAtomic,
        description:
          "Live OpenFDA Drug SPL Labels, Class I-III Enforcement Recalls & FAERS Adverse Event Counts ($0.002 Base USDC)",
        bazaarMeta: {
          method: req.method === "POST" ? "POST" : "GET",
          queryParams: { drug: DEFAULT_DRUG, mode: "all", limit: "5" },
          bodyParams: { drug: DEFAULT_DRUG, mode: "all", limit: 5 },
          outputExample: getSampleFda(),
        },
        validateInput: () => {
          const chk = validateFdaParams(params);
          return chk.ok ? null : chk.error;
        },
        runner: () => runFdaLookup(params),
      });
    }

    // Paid x402 route 3: /api/med/trials ($0.003 Base USDC)
    if (pathname === "/api/med/trials" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const params =
        req.method === "POST"
          ? await readJsonBody(req)
          : {
              condition: parsedUrl.searchParams.get("condition") || "",
              intervention: parsedUrl.searchParams.get("intervention") || "",
              sponsor: parsedUrl.searchParams.get("sponsor") || "",
              status: parsedUrl.searchParams.get("status") || "RECRUITING",
              limit: parsedUrl.searchParams.get("limit") ? Number(parsedUrl.searchParams.get("limit")) : 5,
            };
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.trialsAtomic,
        description:
          "NIH ClinicalTrials.gov v2 Biotech Pipeline Search: NCT IDs, phases, sponsors, enrollment & primary completion dates ($0.003 Base USDC)",
        bazaarMeta: {
          method: req.method === "POST" ? "POST" : "GET",
          queryParams: { condition: DEFAULT_CONDITION, intervention: DEFAULT_DRUG, status: "RECRUITING", limit: "5" },
          bodyParams: { condition: DEFAULT_CONDITION, intervention: DEFAULT_DRUG, status: "RECRUITING", limit: 5 },
          outputExample: getSampleTrials(),
        },
        validateInput: () => {
          const chk = validateTrialsParams(params);
          return chk.ok ? null : chk.error;
        },
        runner: () => runTrialsLookup(params),
      });
    }

    if (pathname === "/mcp" && req.method === "POST") {
      const rpc = await readJsonBody(req);
      const reply = await handleMcpRequest(rpc, { baseUrl, headers: req.headers });
      if (reply === null) return sendRaw(req, res, 202, "");
      return sendJson(req, res, 200, reply);
    }

    if (pathname === "/mcp" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        service: SERVICE_NAME,
        transport: "streamable-http",
        endpoint: `${baseUrl}/mcp`,
        tools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.annotations?.title })),
      });
    }

    return sendJson(req, res, 404, { error: `Route not found: ${pathname}` });
  } catch (err) {
    return sendJson(req, res, 500, { error: err?.message || "Internal server error" });
  }
}
