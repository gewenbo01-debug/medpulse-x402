/**
 * Streamable HTTP & stdio MCP Server for MedPulse x402.
 */

import {
  CANONICAL_URL,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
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
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "search_us_npi_providers",
    description:
      "Search US CMS NPPES v2.1 Healthcare Providers, Dentists, Pharmacies & Clinics with exact ISO/IEC 7812 Luhn 80840 NPI validation (or pass sample=true).",
    annotations: {
      title: "US CMS NPPES NPI Lookup",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        number: { type: "string", minLength: 10, maxLength: 10, description: "Optional 10-digit US NPI number" },
        taxonomy: { type: "string", maxLength: 80, description: "Specialty/taxonomy e.g. Dentist, Cardiology, Pharmacy" },
        state: { type: "string", minLength: 2, maxLength: 2, description: "2-letter US state e.g. CA, NY, TX" },
        city: { type: "string", maxLength: 60, description: "Optional US city" },
        name: { type: "string", maxLength: 80, description: "Optional provider or organization name" },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Results 1..20 (default 5)" },
        sample: { type: "boolean", description: "Return calibrated offline sample without network calls" },
      },
    },
  },
  {
    name: "lookup_openfda_drug_safety",
    description:
      "Fetch live OpenFDA drug SPL labels, NDC codes, ongoing Class I-III enforcement recalls & top FAERS adverse reactions (or pass sample=true).",
    annotations: {
      title: "OpenFDA Drug Safety & Recalls",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        drug: { type: "string", maxLength: 100, description: "Brand or generic drug name (default semaglutide)" },
        mode: { type: "string", enum: ["all", "label", "recalls", "events"], description: "Dataset subset (default all)" },
        classification: { type: "string", enum: ["Class I", "Class II", "Class III"], description: "Optional FDA recall class filter" },
        limit: { type: "integer", minimum: 1, maximum: 15, description: "Results 1..15 (default 5)" },
        sample: { type: "boolean", description: "Return calibrated offline sample without network calls" },
      },
    },
  },
  {
    name: "search_clinical_trials",
    description:
      "Query NIH ClinicalTrials.gov v2 biotech pipeline studies by condition, drug/intervention, sponsor & recruiting status (or pass sample=true).",
    annotations: {
      title: "ClinicalTrials.gov v2 Pipeline",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        condition: { type: "string", maxLength: 100, description: "Disease/condition e.g. obesity, diabetes" },
        intervention: { type: "string", maxLength: 100, description: "Drug/intervention e.g. semaglutide" },
        sponsor: { type: "string", maxLength: 100, description: "Optional sponsor e.g. Novo Nordisk" },
        status: {
          type: "string",
          enum: ["RECRUITING", "ACTIVE_NOT_RECRUITING", "COMPLETED", "NOT_YET_RECRUITING", "ALL"],
          description: "Recruitment status (default RECRUITING)",
        },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Results 1..20 (default 5)" },
        sample: { type: "boolean", description: "Return calibrated offline sample without network calls" },
      },
    },
  },
  {
    name: "search_us_npi_providers_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): live CMS NPPES v2.1 provider/dental lookup + ISO 80840 Luhn validation & SHA-256 auditReceipt.",
    annotations: {
      title: "Paid US NPI Lookup (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        number: { type: "string", minLength: 10, maxLength: 10 },
        taxonomy: { type: "string", maxLength: 80 },
        state: { type: "string", minLength: 2, maxLength: 2 },
        city: { type: "string", maxLength: 60 },
        name: { type: "string", maxLength: 80 },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
    },
  },
  {
    name: "lookup_openfda_drug_safety_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): OpenFDA drug label, Class I-III recalls, FAERS reaction counts & SHA-256 auditReceipt.",
    annotations: {
      title: "Paid OpenFDA Safety (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        drug: { type: "string", maxLength: 100 },
        mode: { type: "string", enum: ["all", "label", "recalls", "events"] },
        classification: { type: "string", enum: ["Class I", "Class II", "Class III"] },
        limit: { type: "integer", minimum: 1, maximum: 15 },
      },
    },
  },
  {
    name: "search_clinical_trials_paid",
    description:
      "Paid x402 endpoint ($0.003 Base USDC): ClinicalTrials.gov v2 study pipeline + SHA-256 auditReceipt.",
    annotations: {
      title: "Paid ClinicalTrials v2 (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        condition: { type: "string", maxLength: 100 },
        intervention: { type: "string", maxLength: 100 },
        sponsor: { type: "string", maxLength: 100 },
        status: { type: "string", enum: ["RECRUITING", "ACTIVE_NOT_RECRUITING", "COMPLETED", "NOT_YET_RECRUITING", "ALL"] },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(id, code, message, data = undefined) {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } };
}

function toolTextResult(data, isError = false) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

export async function handleMcpRequest(rpc, { baseUrl = CANONICAL_URL, headers = {} } = {}) {
  if (!rpc || typeof rpc !== "object") {
    return jsonRpcError(null, -32600, "Invalid JSON-RPC request");
  }
  const { id = null, method, params = {} } = rpc;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "initialize") {
    return jsonRpcResult(id, {
      protocolVersion: params?.protocolVersion || "2025-03-26",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: SERVICE_ID, version: SERVICE_VERSION },
      instructions: `${SERVICE_NAME} (${baseUrl}) provides zero-key US CMS NPPES NPI provider lookup, OpenFDA drug safety & ClinicalTrials.gov v2 intelligence.`,
    });
  }

  if (method === "ping") return jsonRpcResult(id, {});
  if (method === "tools/list") return jsonRpcResult(id, { tools: TOOL_LIST });

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};

    if (toolName === "search_us_npi_providers") {
      if (args.sample) return jsonRpcResult(id, toolTextResult(getSampleNpi()));
      const chk = validateNpiParams(args);
      if (!chk.ok) return jsonRpcResult(id, toolTextResult({ error: chk.error }, true));
      return jsonRpcResult(id, toolTextResult(await runNpiLookup(args)));
    }

    if (toolName === "lookup_openfda_drug_safety") {
      if (args.sample) return jsonRpcResult(id, toolTextResult(getSampleFda()));
      const chk = validateFdaParams(args);
      if (!chk.ok) return jsonRpcResult(id, toolTextResult({ error: chk.error }, true));
      return jsonRpcResult(id, toolTextResult(await runFdaLookup(args)));
    }

    if (toolName === "search_clinical_trials") {
      if (args.sample) return jsonRpcResult(id, toolTextResult(getSampleTrials()));
      const chk = validateTrialsParams(args);
      if (!chk.ok) return jsonRpcResult(id, toolTextResult({ error: chk.error }, true));
      return jsonRpcResult(id, toolTextResult(await runTrialsLookup(args)));
    }

    const paidSpecs = {
      search_us_npi_providers_paid: {
        amountAtomic: PRICING.npiAtomic,
        resourceUrl: `${baseUrl}/api/med/npi`,
        description: "US NPPES v2.1 provider/dental lookup + Luhn 80840 check ($0.002 Base USDC)",
        validate: () => validateNpiParams(args),
        run: () => runNpiLookup(args),
      },
      lookup_openfda_drug_safety_paid: {
        amountAtomic: PRICING.fdaAtomic,
        resourceUrl: `${baseUrl}/api/med/fda`,
        description: "OpenFDA drug labels, recalls & FAERS reaction counts ($0.002 Base USDC)",
        validate: () => validateFdaParams(args),
        run: () => runFdaLookup(args),
      },
      search_clinical_trials_paid: {
        amountAtomic: PRICING.trialsAtomic,
        resourceUrl: `${baseUrl}/api/med/trials`,
        description: "NIH ClinicalTrials.gov v2 biotech pipeline ($0.003 Base USDC)",
        validate: () => validateTrialsParams(args),
        run: () => runTrialsLookup(args),
      },
    };

    const spec = paidSpecs[toolName];
    if (!spec) return jsonRpcError(id, -32601, `Unknown tool: ${toolName}`);

    const chk = spec.validate();
    if (!chk.ok) return jsonRpcResult(id, toolTextResult({ error: chk.error }, true));

    const paymentHeader = extractPaymentHeader(headers) || args.paymentSignature || null;
    if (!paymentHeader) {
      return jsonRpcResult(
        id,
        toolTextResult(
          buildPaymentRequiredBody({
            amountAtomic: spec.amountAtomic,
            resourceUrl: spec.resourceUrl,
            description: spec.description,
          }),
          true
        )
      );
    }

    const settled = await verifyAndSettleX402({
      paymentPayload: paymentHeader,
      amountAtomic: spec.amountAtomic,
      resourceUrl: spec.resourceUrl,
      description: spec.description,
    });
    if (!settled.ok) {
      return jsonRpcResult(id, toolTextResult({ error: settled.reason }, true));
    }

    return jsonRpcResult(id, toolTextResult({ ...(await spec.run()), x402_settlement: settled.settlement }));
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
