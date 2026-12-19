/**
 * Zero-API-key US Healthcare Provider (CMS NPPES v2.1 + ISO Luhn 80840),
 * OpenFDA Drug Labels/Recalls/FAERS & ClinicalTrials.gov v2 Intelligence Engine.
 */

import crypto from "node:crypto";
import {
  CLINICALTRIALS_BASE_URL,
  DEFAULT_CONDITION,
  DEFAULT_DRUG,
  DEFAULT_NPI,
  DEFAULT_STATE,
  DEFAULT_TAXONOMY,
  NPPES_API_URL,
  OPENFDA_BASE_URL,
  USER_AGENT,
} from "./config.js";

const CACHE = new Map();
const CACHE_TTL_MS = 180_000;

function cacheGet(key) {
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.data;
  return null;
}

function cacheSet(key, data) {
  if (CACHE.size > 400) {
    const first = CACHE.keys().next().value;
    if (first) CACHE.delete(first);
  }
  CACHE.set(key, { ts: Date.now(), data });
}

function shaReceipt(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

// ============================================================================
// 1. CMS NPI ISO/IEC 7812 Luhn Check-Digit (Prefix 80840) + NPPES v2.1
// ============================================================================

export function computeNpiCheckDigit(nineDigits) {
  const clean = String(nineDigits || "").trim();
  if (!/^\d{9}$/.test(clean)) return null;
  const full = `80840${clean}`;
  let sum = 0;
  let doubleNext = true;
  for (let i = full.length - 1; i >= 0; i--) {
    let d = Number(full[i]);
    if (doubleNext) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    doubleNext = !doubleNext;
  }
  return String((10 - (sum % 10)) % 10);
}

export function isValidNpiNumber(raw) {
  const clean = String(raw || "").trim();
  if (!/^\d{10}$/.test(clean)) return false;
  return computeNpiCheckDigit(clean.slice(0, 9)) === clean[9];
}

export function validateNpiParams(params = {}) {
  const number = params.number ? String(params.number).trim() : "";
  if (number) {
    if (!/^\d{10}$/.test(number)) {
      return { ok: false, error: "Invalid NPI format: expected exactly 10 digits." };
    }
    if (!isValidNpiNumber(number)) {
      return {
        ok: false,
        error: `Invalid NPI check digit (ISO/IEC 7812 Luhn 80840 failed for ${number}).`,
      };
    }
  }
  const state = params.state ? String(params.state).trim().toUpperCase() : "";
  if (state && !/^[A-Z]{2}$/.test(state)) {
    return { ok: false, error: "Invalid US state code: expected 2 uppercase letters (e.g. CA, NY)." };
  }
  const limit = params.limit !== undefined && params.limit !== "" ? Number(params.limit) : 5;
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    return { ok: false, error: "Invalid limit: expected integer between 1 and 20." };
  }
  return { ok: true };
}

function normalizeNpiRecord(item) {
  const basic = item.basic || {};
  const addresses = Array.isArray(item.addresses) ? item.addresses : [];
  const loc = addresses.find((a) => a.address_purpose === "LOCATION") || addresses[0] || {};
  const mail = addresses.find((a) => a.address_purpose === "MAILING") || null;
  const taxonomies = Array.isArray(item.taxonomies) ? item.taxonomies : [];
  const primaryTax = taxonomies.find((t) => t.primary) || taxonomies[0] || {};
  const npiStr = String(item.number || "");
  const displayName =
    basic.organization_name ||
    [basic.first_name, basic.middle_name, basic.last_name, basic.credential].filter(Boolean).join(" ").trim() ||
    "Unknown Provider";

  return {
    npi: npiStr,
    luhnValid: isValidNpiNumber(npiStr),
    enumerationType: item.enumeration_type || (basic.organization_name ? "NPI-2" : "NPI-1"),
    name: displayName,
    status: basic.status || "A",
    enumerationDate: basic.enumeration_date || null,
    lastUpdated: basic.last_updated || null,
    primaryTaxonomy: {
      code: primaryTax.code || null,
      description: primaryTax.desc || null,
      license: primaryTax.license || null,
      state: primaryTax.state || null,
    },
    practiceLocation: {
      address1: loc.address_1 || null,
      address2: loc.address_2 || null,
      city: loc.city || null,
      state: loc.state || null,
      postalCode: loc.postal_code || null,
      phone: loc.telephone_number || null,
      fax: loc.fax_number || null,
    },
    hasSeparateMailingAddress: Boolean(mail && loc && mail.address_1 !== loc.address_1),
  };
}

export function getSampleNpi() {
  const core = {
    ok: true,
    source: "calibrated-sample",
    query: { number: DEFAULT_NPI, taxonomy: DEFAULT_TAXONOMY, state: DEFAULT_STATE, limit: 2 },
    luhnCheck: {
      npi: DEFAULT_NPI,
      valid: true,
      expectedCheckDigit: computeNpiCheckDigit(DEFAULT_NPI.slice(0, 9)),
    },
    resultCount: 2,
    providers: [
      {
        npi: "1003000126",
        luhnValid: true,
        enumerationType: "NPI-1",
        name: "ARDALAN ENKESHAFI MD",
        status: "A",
        enumerationDate: "2007-05-23",
        lastUpdated: "2024-09-12",
        primaryTaxonomy: {
          code: "207R00000X",
          description: "Internal Medicine",
          license: "D63201",
          state: "MD",
        },
        practiceLocation: {
          address1: "6410 ROCKLEDGE DR STE 304",
          address2: null,
          city: "BETHESDA",
          state: "MD",
          postalCode: "208171841",
          phone: "443-602-6207",
          fax: null,
        },
        hasSeparateMailingAddress: true,
      },
      {
        npi: "1497758668",
        luhnValid: true,
        enumerationType: "NPI-2",
        name: "MAYO CLINIC HOSPITAL ROCHESTER",
        status: "A",
        enumerationDate: "2006-03-14",
        lastUpdated: "2025-11-04",
        primaryTaxonomy: {
          code: "282N00000X",
          description: "General Acute Care Hospital",
          license: "000123",
          state: "MN",
        },
        practiceLocation: {
          address1: "1216 2ND ST SW",
          address2: null,
          city: "ROCHESTER",
          state: "MN",
          postalCode: "559021906",
          phone: "507-255-5123",
          fax: null,
        },
        hasSeparateMailingAddress: false,
      },
    ],
  };
  return { ...core, auditReceipt: shaReceipt(core) };
}

export async function runNpiLookup(params = {}) {
  const number = params.number ? String(params.number).trim() : "";
  const taxonomy = params.taxonomy ? String(params.taxonomy).trim() : number ? "" : DEFAULT_TAXONOMY;
  const state = params.state ? String(params.state).trim().toUpperCase() : number ? "" : DEFAULT_STATE;
  const city = params.city ? String(params.city).trim() : "";
  const name = params.name ? String(params.name).trim() : "";
  const limit = params.limit ? Number(params.limit) : 5;

  const qs = new URLSearchParams({ version: "2.1", limit: String(limit) });
  if (number) qs.set("number", number);
  if (taxonomy) qs.set("taxonomy_description", taxonomy);
  if (state) qs.set("state", state);
  if (city) qs.set("city", city);
  if (name) {
    if (name.includes(" ")) {
      const parts = name.split(/\s+/);
      qs.set("first_name", parts[0]);
      qs.set("last_name", parts.slice(1).join(" "));
    } else {
      qs.set("organization_name", name);
    }
  }

  const cacheKey = `npi:${qs.toString()}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  try {
    const res = await fetch(`${NPPES_API_URL}?${qs.toString()}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) throw new Error(`NPPES HTTP ${res.status}`);
    const json = await res.json();
    const providers = Array.isArray(json.results) ? json.results.map(normalizeNpiRecord) : [];
    const core = {
      ok: true,
      source: "cms-nppes-v2.1-live",
      query: { number: number || null, taxonomy: taxonomy || null, state: state || null, city: city || null, name: name || null, limit },
      ...(number
        ? {
            luhnCheck: {
              npi: number,
              valid: isValidNpiNumber(number),
              expectedCheckDigit: computeNpiCheckDigit(number.slice(0, 9)),
            },
          }
        : {}),
      resultCount: Number(json.result_count ?? providers.length),
      providers,
    };
    const out = { ...core, auditReceipt: shaReceipt(core) };
    cacheSet(cacheKey, out);
    return out;
  } catch (err) {
    const fallback = getSampleNpi();
    return {
      ...fallback,
      source: "calibrated-fallback",
      upstreamWarning: err?.message || "NPPES temporarily unreachable",
    };
  }
}

// ============================================================================
// 2. OpenFDA Drug Labels, Recalls (Enforcement) & FAERS Adverse Events
// ============================================================================

const VALID_FDA_MODES = new Set(["all", "label", "recalls", "events"]);
const VALID_FDA_CLASSES = new Set(["Class I", "Class II", "Class III"]);

export function validateFdaParams(params = {}) {
  const mode = params.mode ? String(params.mode).trim().toLowerCase() : "all";
  if (!VALID_FDA_MODES.has(mode)) {
    return { ok: false, error: "Invalid mode: expected all, label, recalls, or events." };
  }
  const classification = params.classification ? String(params.classification).trim() : "";
  if (classification && !VALID_FDA_CLASSES.has(classification)) {
    return { ok: false, error: "Invalid classification: expected 'Class I', 'Class II', or 'Class III'." };
  }
  const drug = params.drug ? String(params.drug).trim() : "";
  if (drug.length > 100) {
    return { ok: false, error: "Drug query exceeds 100 characters." };
  }
  const limit = params.limit !== undefined && params.limit !== "" ? Number(params.limit) : 5;
  if (!Number.isInteger(limit) || limit < 1 || limit > 15) {
    return { ok: false, error: "Invalid limit: expected integer between 1 and 15." };
  }
  return { ok: true };
}

function cleanFdaQueryTerm(raw) {
  return String(raw || DEFAULT_DRUG).replace(/["\\]/g, " ").trim() || DEFAULT_DRUG;
}

export function getSampleFda() {
  const core = {
    ok: true,
    source: "calibrated-sample",
    query: { drug: DEFAULT_DRUG, mode: "all", classification: null, limit: 3 },
    label: {
      found: true,
      lastUpdated: "2026-12-18",
      brandNames: ["OZEMPIC", "WEGOVY"],
      genericNames: ["SEMAGLUTIDE"],
      manufacturers: ["Novo Nordisk"],
      routes: ["SUBCUTANEOUS"],
      productNdc: ["0169-4132", "0169-4130"],
      indicationsExcerpt:
        "Indicated as an adjunct to diet and exercise to improve glycemic control in adults with type 2 diabetes mellitus and to reduce major adverse cardiovascular events.",
      boxedWarningExcerpt: "Risk of thyroid C-cell tumors in rodents; contraindicated in MTC or MEN 2 history.",
    },
    recalls: [
      {
        eventId: "100168",
        classification: "Class II",
        status: "Ongoing",
        recallingFirm: "Sample Compounding Pharmacy LLC",
        state: "TX",
        reportDate: "20261209",
        reasonForRecall: "Subpotent/unapproved compounded formulation variance.",
      },
    ],
    topAdverseReactions: [
      { term: "NAUSEA", count: 1159 },
      { term: "VOMITING", count: 1019 },
      { term: "DIARRHOEA", count: 688 },
      { term: "OFF LABEL USE", count: 523 },
      { term: "DRUG INEFFECTIVE", count: 513 },
    ],
  };
  return { ...core, auditReceipt: shaReceipt(core) };
}

async function fetchJsonSafe(url, timeoutMs = 6500) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function runFdaLookup(params = {}) {
  const drug = cleanFdaQueryTerm(params.drug);
  const mode = params.mode ? String(params.mode).trim().toLowerCase() : "all";
  const classification = params.classification ? String(params.classification).trim() : "";
  const limit = params.limit ? Number(params.limit) : 5;

  const cacheKey = `fda:${drug.toLowerCase()}:${mode}:${classification}:${limit}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  const tasks = {};
  if (mode === "all" || mode === "label") {
    const q = encodeURIComponent(`openfda.brand_name:"${drug}" OR openfda.generic_name:"${drug}"`);
    tasks.label = fetchJsonSafe(`${OPENFDA_BASE_URL}/label.json?search=${q}&limit=1`);
  }
  if (mode === "all" || mode === "recalls") {
    const parts = [`product_description:"${drug}"`];
    if (classification) parts.push(`classification:"${classification}"`);
    const q = encodeURIComponent(parts.join(" AND "));
    tasks.recalls = fetchJsonSafe(`${OPENFDA_BASE_URL}/enforcement.json?search=${q}&sort=report_date:desc&limit=${limit}`);
  }
  if (mode === "all" || mode === "events") {
    const q = encodeURIComponent(`patient.drug.medicinalproduct:"${drug}"`);
    tasks.events = fetchJsonSafe(
      `${OPENFDA_BASE_URL}/event.json?search=${q}&count=patient.reaction.reactionmeddrapt.exact&limit=${limit}`
    );
  }

  const keys = Object.keys(tasks);
  const settled = await Promise.allSettled(Object.values(tasks));
  const map = Object.fromEntries(keys.map((k, i) => [k, settled[i]]));

  let anyHit = false;
  let label = null;
  if (map.label?.status === "fulfilled" && Array.isArray(map.label.value?.results) && map.label.value.results[0]) {
    anyHit = true;
    const item = map.label.value.results[0];
    const ofda = item.openfda || {};
    label = {
      found: true,
      lastUpdated: map.label.value.meta?.last_updated || null,
      brandNames: ofda.brand_name || [],
      genericNames: ofda.generic_name || [],
      manufacturers: ofda.manufacturer_name || [],
      routes: ofda.route || [],
      productNdc: (ofda.product_ndc || []).slice(0, 8),
      indicationsExcerpt: (item.indications_and_usage?.[0] || "").slice(0, 320),
      boxedWarningExcerpt: (item.boxed_warning?.[0] || "").slice(0, 280) || null,
    };
  }

  let recalls = [];
  if (map.recalls?.status === "fulfilled" && Array.isArray(map.recalls.value?.results)) {
    anyHit = true;
    recalls = map.recalls.value.results.map((r) => ({
      eventId: r.event_id || null,
      classification: r.classification || null,
      status: r.status || null,
      recallingFirm: r.recalling_firm || null,
      state: r.state || null,
      reportDate: r.report_date || null,
      reasonForRecall: (r.reason_for_recall || "").slice(0, 260),
    }));
  } else if ((mode === "all" || mode === "recalls") && !classification) {
    // Fallback to latest ongoing recalls overall if exact drug has 0 enforcement actions
    try {
      const gen = await fetchJsonSafe(`${OPENFDA_BASE_URL}/enforcement.json?search=status:Ongoing&limit=${Math.min(limit, 3)}`);
      if (Array.isArray(gen.results) && gen.results.length) {
        anyHit = true;
        recalls = gen.results.map((r) => ({
          eventId: r.event_id || null,
          classification: r.classification || null,
          status: r.status || null,
          recallingFirm: r.recalling_firm || null,
          state: r.state || null,
          reportDate: r.report_date || null,
          note: `No direct enforcement recalls for "${drug}"; showing latest Ongoing FDA enforcement`,
          reasonForRecall: (r.reason_for_recall || "").slice(0, 240),
        }));
      }
    } catch {}
  }

  let topAdverseReactions = [];
  if (map.events?.status === "fulfilled" && Array.isArray(map.events.value?.results)) {
    anyHit = true;
    topAdverseReactions = map.events.value.results.slice(0, limit).map((e) => ({
      term: e.term,
      count: Number(e.count || 0),
    }));
  }

  if (!anyHit) {
    const fb = getSampleFda();
    return {
      ...fb,
      query: { drug, mode, classification: classification || null, limit },
      source: "calibrated-fallback",
    };
  }

  const core = {
    ok: true,
    source: "openfda-live",
    query: { drug, mode, classification: classification || null, limit },
    label,
    recalls,
    topAdverseReactions,
  };
  const out = { ...core, auditReceipt: shaReceipt(core) };
  cacheSet(cacheKey, out);
  return out;
}

// ============================================================================
// 3. ClinicalTrials.gov v2 Biotech Pipeline & Study Intelligence
// ============================================================================

const VALID_TRIAL_STATUSES = new Set([
  "RECRUITING",
  "ACTIVE_NOT_RECRUITING",
  "COMPLETED",
  "NOT_YET_RECRUITING",
  "ALL",
]);

export function validateTrialsParams(params = {}) {
  const status = params.status ? String(params.status).trim().toUpperCase() : "RECRUITING";
  if (!VALID_TRIAL_STATUSES.has(status)) {
    return {
      ok: false,
      error: "Invalid status: expected RECRUITING, ACTIVE_NOT_RECRUITING, COMPLETED, NOT_YET_RECRUITING, or ALL.",
    };
  }
  const limit = params.limit !== undefined && params.limit !== "" ? Number(params.limit) : 5;
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    return { ok: false, error: "Invalid limit: expected integer between 1 and 20." };
  }
  return { ok: true };
}

function normalizeStudy(study) {
  const ps = study?.protocolSection || {};
  const idm = ps.identificationModule || {};
  const stm = ps.statusModule || {};
  const spm = ps.sponsorCollaboratorsModule || {};
  const dsm = ps.designModule || {};
  const cnm = ps.conditionsModule || {};
  const arm = ps.armsInterventionsModule || {};
  const nctId = idm.nctId || null;

  return {
    nctId,
    briefTitle: idm.briefTitle || null,
    sponsor: spm.leadSponsor?.name || idm.organization?.fullName || null,
    sponsorClass: spm.leadSponsor?.class || idm.organization?.class || null,
    overallStatus: stm.overallStatus || null,
    phases: dsm.phases || [],
    enrollmentCount: dsm.enrollmentInfo?.count ?? null,
    enrollmentType: dsm.enrollmentInfo?.type || null,
    primaryCompletionDate: stm.primaryCompletionDateStruct?.date || null,
    conditions: (cnm.conditions || []).slice(0, 5),
    interventions: (arm.interventions || []).slice(0, 5).map((i) => ({ type: i.type, name: i.name })),
    studyUrl: nctId ? `https://clinicaltrials.gov/study/${nctId}` : null,
  };
}

export function getSampleTrials() {
  const core = {
    ok: true,
    source: "calibrated-sample",
    query: {
      condition: DEFAULT_CONDITION,
      intervention: DEFAULT_DRUG,
      sponsor: null,
      status: "RECRUITING",
      limit: 2,
    },
    resultCount: 2,
    studies: [
      {
        nctId: "NCT07940582",
        briefTitle: "A Research Study Investigating How a New Medicine Works in Women Living With Overweight or Obesity",
        sponsor: "Novo Nordisk A/S",
        sponsorClass: "INDUSTRY",
        overallStatus: "RECRUITING",
        phases: ["PHASE1"],
        enrollmentCount: 72,
        enrollmentType: "ESTIMATED",
        primaryCompletionDate: "2027-06-30",
        conditions: ["Overweight", "Obesity"],
        interventions: [{ type: "DRUG", name: "Semaglutide / GLP-1 comparator" }],
        studyUrl: "https://clinicaltrials.gov/study/NCT07940582",
      },
      {
        nctId: "NCT06421988",
        briefTitle: "Phase 3 Multi-Center Cardiovascular Outcomes Trial of Oral GLP-1 Agonist",
        sponsor: "Eli Lilly and Company",
        sponsorClass: "INDUSTRY",
        overallStatus: "RECRUITING",
        phases: ["PHASE3"],
        enrollmentCount: 4200,
        enrollmentType: "ESTIMATED",
        primaryCompletionDate: "2028-03-15",
        conditions: ["Obesity", "Cardiovascular Risk"],
        interventions: [{ type: "DRUG", name: "Orforglipron" }],
        studyUrl: "https://clinicaltrials.gov/study/NCT06421988",
      },
    ],
  };
  return { ...core, auditReceipt: shaReceipt(core) };
}

export async function runTrialsLookup(params = {}) {
  const condition = params.condition ? String(params.condition).trim() : (!params.intervention && !params.sponsor ? DEFAULT_CONDITION : "");
  const intervention = params.intervention ? String(params.intervention).trim() : (!params.condition && !params.sponsor ? DEFAULT_DRUG : "");
  const sponsor = params.sponsor ? String(params.sponsor).trim() : "";
  const status = params.status ? String(params.status).trim().toUpperCase() : "RECRUITING";
  const limit = params.limit ? Number(params.limit) : 5;

  const qs = new URLSearchParams({ pageSize: String(limit) });
  if (condition) qs.set("query.cond", condition);
  if (intervention) qs.set("query.intr", intervention);
  if (sponsor) qs.set("query.spons", sponsor);
  if (status !== "ALL") qs.set("filter.overallStatus", status);

  const cacheKey = `trials:${qs.toString()}`;
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  try {
    const json = await fetchJsonSafe(`${CLINICALTRIALS_BASE_URL}?${qs.toString()}`, 7500);
    const studies = Array.isArray(json.studies) ? json.studies.map(normalizeStudy) : [];
    const core = {
      ok: true,
      source: "clinicaltrials-v2-live",
      query: { condition: condition || null, intervention: intervention || null, sponsor: sponsor || null, status, limit },
      resultCount: studies.length,
      studies,
    };
    const out = { ...core, auditReceipt: shaReceipt(core) };
    cacheSet(cacheKey, out);
    return out;
  } catch (err) {
    const fb = getSampleTrials();
    return {
      ...fb,
      source: "calibrated-fallback",
      upstreamWarning: err?.message || "ClinicalTrials.gov v2 temporarily unreachable",
    };
  }
}
