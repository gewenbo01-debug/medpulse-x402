/**
 * Discovery descriptors for MedPulse x402:
 * /.well-known/x402.json, /.well-known/mcp.json, /openapi.json, /llms.txt
 */

import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  DEFAULT_CONDITION,
  DEFAULT_DRUG,
  DEFAULT_NPI,
  DEFAULT_STATE,
  DEFAULT_TAXONOMY,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SAMPLE_NPIS,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { getSampleFda, getSampleNpi, getSampleTrials } from "./medEngine.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "GET",
      url: `${baseUrl}/api/med/npi`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Zero-key US CMS NPPES v2.1 healthcare provider, dentist & clinic lookup with ISO/IEC 7812 Luhn 80840 NPI validation ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.npiAtomic,
        "US NPPES NPI provider/dental/clinic lookup with Luhn 80840 check ($0.002 Base USDC)",
        `${baseUrl}/api/med/npi`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/med/fda`,
      pricing: "$0.002 USDC (Base)",
      description:
        "Live OpenFDA drug SPL labels, NDC lookup, Class I-III enforcement recalls & FAERS adverse reaction counts ($0.002 Base USDC)",
      accepts: buildAccept(
        PRICING.fdaAtomic,
        "OpenFDA drug label, recalls & FAERS adverse event safety intelligence ($0.002 Base USDC)",
        `${baseUrl}/api/med/fda`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/med/trials`,
      pricing: "$0.003 USDC (Base)",
      description:
        "NIH ClinicalTrials.gov v2 biotech pipeline search: NCT IDs, phases, sponsors, enrollment & primary completion dates ($0.003 Base USDC)",
      accepts: buildAccept(
        PRICING.trialsAtomic,
        "ClinicalTrials.gov v2 live biotech pipeline & recruiting trials ($0.003 Base USDC)",
        `${baseUrl}/api/med/trials`
      ),
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — US NPI Provider Registry, OpenFDA Drug Safety & ClinicalTrials.gov v2`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/npi`,
    resources: [
      `${baseUrl}/api/med/npi`,
      `${baseUrl}/api/med/fda`,
      `${baseUrl}/api/med/trials`,
    ],
    accepts: endpoints[0].accepts,
    endpoints,
    discovery: {
      mcp: `${baseUrl}/mcp`,
      mcpManifest: `${baseUrl}/.well-known/mcp.json`,
      openapi: `${baseUrl}/openapi.json`,
      llms: `${baseUrl}/llms.txt`,
    },
    hub: HUB_URL,
  };
}

export function buildMcpManifest(baseUrl = CANONICAL_URL) {
  return {
    name: SERVICE_ID,
    displayName: SERVICE_NAME,
    version: SERVICE_VERSION,
    description:
      "Zero-API-key US CMS NPPES v2.1 NPI provider lookup (+ Luhn 80840), OpenFDA drug labels/recalls/FAERS events & ClinicalTrials.gov v2.",
    url: baseUrl,
    remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
    x402: {
      network: "eip155:8453",
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      endpoints: [
        { path: "/api/med/npi", method: "GET", priceUsd: "0.002", amountAtomic: PRICING.npiAtomic },
        { path: "/api/med/fda", method: "GET", priceUsd: "0.002", amountAtomic: PRICING.fdaAtomic },
        { path: "/api/med/trials", method: "GET", priceUsd: "0.003", amountAtomic: PRICING.trialsAtomic },
      ],
    },
    repository: GITHUB_REPO_URL,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  const sampleNpi = getSampleNpi();
  const sampleFda = getSampleFda();
  const sampleTrials = getSampleTrials();
  return {
    openapi: "3.1.0",
    info: {
      title: SERVICE_NAME,
      version: SERVICE_VERSION,
      description:
        "Zero-API-key US CMS NPPES v2.1 healthcare provider & dental lookup, OpenFDA drug labels/recalls/FAERS events & NIH ClinicalTrials.gov v2 API.",
      contact: {
        name: "Psyverse",
        url: PAYMENT_PORTAL,
      },
      "x-guidance":
        `1. Test FREE /api/health, /api/sample/npi, /api/sample/fda, /api/sample/trials, or /mcp first. 2. Paid x402 routes require EIP-3009 USDC on Base (eip155:8453) to ${PAY_TO_ADDRESS} via PAYMENT-SIGNATURE ($0.002-$0.003). 3. Unlock the $19 MedPulse Data Kit ZIP via POST /api/verify-tx.`,
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "getHealth",
          summary: "Service health and endpoint pricing",
          security: [],
          responses: { "200": { description: "Healthy service status JSON" } },
        },
      },
      "/api/sample/npi": {
        get: {
          operationId: "sampleNpiProviders",
          summary: "Calibrated offline US NPPES NPI & Luhn 80840 sample",
          security: [],
          responses: {
            "200": {
              description: "Sample NPI provider payload",
              content: { "application/json": { example: sampleNpi } },
            },
          },
        },
      },
      "/api/sample/fda": {
        get: {
          operationId: "sampleFdaSafety",
          summary: "Calibrated offline OpenFDA drug label, recalls & FAERS sample",
          security: [],
          responses: {
            "200": {
              description: "Sample OpenFDA payload",
              content: { "application/json": { example: sampleFda } },
            },
          },
        },
      },
      "/api/sample/trials": {
        get: {
          operationId: "sampleClinicalTrials",
          summary: "Calibrated offline ClinicalTrials.gov v2 study pipeline sample",
          security: [],
          responses: {
            "200": {
              description: "Sample ClinicalTrials v2 payload",
              content: { "application/json": { example: sampleTrials } },
            },
          },
        },
      },
      "/api/med/npi": {
        get: {
          operationId: "lookupUsNpiProviders",
          summary: "US CMS NPPES v2.1 Healthcare Provider & Dental Lookup ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          parameters: [
            { name: "number", in: "query", schema: { type: "string", default: DEFAULT_NPI } },
            { name: "taxonomy", in: "query", schema: { type: "string", default: DEFAULT_TAXONOMY } },
            { name: "state", in: "query", schema: { type: "string", default: DEFAULT_STATE } },
            { name: "city", in: "query", schema: { type: "string" } },
            { name: "name", in: "query", schema: { type: "string" } },
            { name: "limit", in: "query", schema: { type: "integer", default: 5 } },
          ],
          responses: {
            "200": {
              description: "Normalized US NPI provider records + Luhn 80840 verification",
              content: { "application/json": { example: sampleNpi } },
            },
            "402": { description: "x402 Payment Required ($0.002 Base USDC)" },
          },
        },
      },
      "/api/med/fda": {
        get: {
          operationId: "lookupOpenFdaDrugSafety",
          summary: "OpenFDA Drug Labels, Recalls & FAERS Adverse Events ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          parameters: [
            { name: "drug", in: "query", schema: { type: "string", default: DEFAULT_DRUG } },
            { name: "mode", in: "query", schema: { type: "string", default: "all" } },
            { name: "classification", in: "query", schema: { type: "string" } },
            { name: "limit", in: "query", schema: { type: "integer", default: 5 } },
          ],
          responses: {
            "200": {
              description: "Normalized OpenFDA label, enforcement recalls & FAERS reaction counts",
              content: { "application/json": { example: sampleFda } },
            },
            "402": { description: "x402 Payment Required ($0.002 Base USDC)" },
          },
        },
      },
      "/api/med/trials": {
        get: {
          operationId: "searchClinicalTrialsV2",
          summary: "NIH ClinicalTrials.gov v2 Biotech Pipeline Search ($0.003 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.003", currency: "USD" },
          },
          parameters: [
            { name: "condition", in: "query", schema: { type: "string", default: DEFAULT_CONDITION } },
            { name: "intervention", in: "query", schema: { type: "string", default: DEFAULT_DRUG } },
            { name: "sponsor", in: "query", schema: { type: "string" } },
            { name: "status", in: "query", schema: { type: "string", default: "RECRUITING" } },
            { name: "limit", in: "query", schema: { type: "integer", default: 5 } },
          ],
          responses: {
            "200": {
              description: "Normalized ClinicalTrials.gov v2 study cards & SHA-256 auditReceipt",
              content: { "application/json": { example: sampleTrials } },
            },
            "402": { description: "x402 Payment Required ($0.003 Base USDC)" },
          },
        },
      },
      "/mcp": {
        post: {
          operationId: "mcpJsonRpc",
          summary: "Streamable HTTP MCP server (6 healthcare/FDA/biotech tools)",
          security: [],
          responses: { "200": { description: "JSON-RPC 2.0 MCP response" } },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Zero-API-key US Healthcare Provider NPI Registry (CMS NPPES v2.1 + ISO Luhn 80840), OpenFDA Drug Safety & ClinicalTrials.gov v2 API via x402 Base USDC & MCP.

## Free Previews & Discovery
- GET ${baseUrl}/api/health
- GET ${baseUrl}/api/sample/npi
- GET ${baseUrl}/api/sample/fda
- GET ${baseUrl}/api/sample/trials
- GET ${baseUrl}/api/sample-kit (Free 2-file sample ZIP)
- GET ${baseUrl}/openapi.json
- GET ${baseUrl}/.well-known/x402.json
- GET ${baseUrl}/.well-known/mcp.json
- POST ${baseUrl}/mcp (Streamable HTTP MCP: 6 read-only tools)

## Paid x402 Endpoints (Base Mainnet USDC · eip155:8453 · payTo ${PAY_TO_ADDRESS})
- GET/POST ${baseUrl}/api/med/npi ($0.002 USDC) — US NPPES v2.1 provider/dental/clinic search + 80840 Luhn check
- GET/POST ${baseUrl}/api/med/fda ($0.002 USDC) — OpenFDA drug labels, Class I-III recalls & FAERS reaction counts
- GET/POST ${baseUrl}/api/med/trials ($0.003 USDC) — NIH ClinicalTrials.gov v2 biotech pipeline search

## Self-Hosted $19 Data Kit & CLI
- npx -y github:gewenbo01-debug/medpulse-x402 --stdio
- npx -y github:gewenbo01-debug/medpulse-x402 --npi ${SAMPLE_NPIS[0].number}
- Full 8-file ZIP ($19 USDC/USDT 5 chains or PayPal): ${baseUrl}/#kit
- All-67-Kit $59 Sovereign AI Bundle: ${HUB_URL}
`;
}
