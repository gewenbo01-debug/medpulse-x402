/**
 * Core configuration for MedPulse x402
 * (US Healthcare Provider NPI Registry, OpenFDA Drug/Recall/FAERS Safety & ClinicalTrials.gov v2).
 */

export const SERVICE_ID = "medpulse-x402";
export const SERVICE_NAME = "MedPulse x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://med.psyverse.fun";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/medpulse-x402";
export const GLAMA_CONNECTOR_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/medpulse-x402";
export const GLAMA_BADGE_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/medpulse-x402/badges/score.svg";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";

export const LICENSE_SIGNING_SECRET =
  process.env.MEDPULSE_LICENSE_SECRET || "medpulse-x402-data-secret-2026";

export const PRICING = {
  npiAtomic: "2000", // $0.002 USDC on Base
  fdaAtomic: "2000", // $0.002 USDC on Base
  trialsAtomic: "3000", // $0.003 USDC on Base
  kitUsd: 19,
  kitAtomic: 19_000_000,
};

export const NPPES_API_URL = "https://npiregistry.cms.hhs.gov/api/";
export const OPENFDA_BASE_URL = "https://api.fda.gov/drug";
export const CLINICALTRIALS_BASE_URL = "https://clinicaltrials.gov/api/v2/studies";

export const DEFAULT_NPI = "1003000126";
export const DEFAULT_TAXONOMY = "Dentist";
export const DEFAULT_STATE = "CA";
export const DEFAULT_DRUG = "semaglutide";
export const DEFAULT_CONDITION = "obesity";
export const USER_AGENT = "MedPulse/1.0 (https://med.psyverse.fun)";

export const SAMPLE_NPIS = [
  { number: "1003000126", label: "1003000126 · Ardalan Enkeshafi MD (Internal Medicine, MD)" },
  { number: "1497758668", label: "1497758668 · Mayo Clinic Hospital (Rochester, MN)" },
  { number: "1184722779", label: "1184722779 · Stanford Health Care (Palo Alto, CA)" },
  { number: "1841224870", label: "1841224870 · Cleveland Clinic Foundation (Cleveland, OH)" },
];

export const EVM_PAYMENT_CHAINS = {
  base: {
    name: "Base Mainnet",
    chainId: 8453,
    rpcUrl: "https://mainnet.base.org",
    rpcUrls: ["https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://1rpc.io/base"],
    tokens: { USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 } },
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    name: "Arbitrum One",
    chainId: 42161,
    rpcUrl: "https://arb1.arbitrum.io/rpc",
    rpcUrls: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://1rpc.io/arb"],
    tokens: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
    },
    explorer: "https://arbiscan.io/tx/",
  },
  optimism: {
    name: "Optimism",
    chainId: 10,
    rpcUrl: "https://mainnet.optimism.io",
    rpcUrls: ["https://mainnet.optimism.io", "https://optimism-rpc.publicnode.com", "https://1rpc.io/op"],
    tokens: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
    },
    explorer: "https://optimistic.etherscan.io/tx/",
  },
  polygon: {
    name: "Polygon PoS",
    chainId: 137,
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    rpcUrls: ["https://polygon-bor-rpc.publicnode.com", "https://1rpc.io/matic", "https://polygon-rpc.com"],
    tokens: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    },
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    name: "Ethereum Mainnet",
    chainId: 1,
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    rpcUrls: ["https://ethereum-rpc.publicnode.com", "https://1rpc.io/eth", "https://cloudflare-eth.com"],
    tokens: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
    },
    explorer: "https://etherscan.io/tx/",
  },
};

export const MED_GUIDES = [
  {
    slug: "us-nppes-npi-provider-lookup-api-x402",
    title: "Zero-Key US NPPES NPI Registry & Dental/Clinic Lead API ($0.002 Base USDC)",
    description:
      "Verify 8M+ US physicians, dentists, pharmacies & clinics via official CMS NPPES v2.1 with ISO/IEC 7812 Luhn 80840 check-digit validation before x402 billing.",
    summary:
      "Commercial healthcare provider enrichment APIs charge $0.10/call or $99/mo minimums for public CMS NPPES data. MedPulse verifies the 10-digit NPI Luhn checksum locally and streams normalized taxonomy, practice addresses, phone numbers & license states for $0.002 per call.",
    faqs: [
      {
        q: "How does MedPulse validate 10-digit US NPI numbers before billing?",
        a: "Every NPI passes an ISO/IEC 7812 Luhn check-digit verification with the CMS 80840 prefix prior to x402 payment settlement, rejecting malformed NPIs with HTTP 400.",
      },
      {
        q: "Can agents search dental practices or clinics by specialty and state?",
        a: "Yes. Pass taxonomy=Dentist and state=CA (plus optional city or name) to /api/med/npi or the search_us_npi_providers MCP tool.",
      },
    ],
  },
  {
    slug: "openfda-drug-labels-recalls-faers-api",
    title: "OpenFDA Drug Label, Class I-III Recall & FAERS Adverse Event API ($0.002)",
    description:
      "Query FDA SPL product labels, NDC codes, ongoing enforcement recalls, and top FAERS adverse reaction counts in one normalized JSON call via x402 & MCP.",
    summary:
      "Pharmacovigilance and medical AI agents normally stitch three separate OpenFDA endpoints and manually parse nested SPL text arrays. MedPulse fuses drug labels, active enforcement recalls, and FAERS reaction counts into a single $0.002 call.",
    faqs: [
      {
        q: "Which OpenFDA datasets are queried by /api/med/fda?",
        a: "MedPulse queries /drug/label.json, /drug/enforcement.json, and /drug/event.json in parallel with a 180-second cache and calibrated fallback.",
      },
      {
        q: "Can I filter FDA recalls by severity class?",
        a: "Yes. Pass mode=recalls and classification=Class I (or Class II / Class III) to isolate critical ongoing drug recalls.",
      },
    ],
  },
  {
    slug: "clinicaltrials-gov-v2-biotech-pipeline-api",
    title: "ClinicalTrials.gov v2 Biotech Pipeline & Recruiting Trials API ($0.003)",
    description:
      "Monitor recruiting Phase 1-4 clinical trials, sponsor pipelines, enrollment targets & primary completion dates across NIH ClinicalTrials.gov v2.",
    summary:
      "Biotech analysts and patient-matching agents need structured NCT study pipelines without wrestling nested protocolSection schemas. MedPulse normalizes NCT ID, sponsor, phase, enrollment, conditions, interventions & completion dates in one $0.003 call.",
    faqs: [
      {
        q: "Does /api/med/trials filter by recruitment status and drug intervention?",
        a: "Yes. Combine condition, intervention, sponsor, and status (RECRUITING, ACTIVE_NOT_RECRUITING, COMPLETED, or ALL) with up to 20 trials per call.",
      },
      {
        q: "Are upstream NIH API keys required?",
        a: "Zero API keys required. MedPulse runs directly against public NIH ClinicalTrials.gov v2 and CMS/FDA endpoints.",
      },
    ],
  },
  {
    slug: "npi-luhn-80840-checksum-validation-guide",
    title: "How CMS 80840 NPI Luhn Check-Digit Validation Prevents Billing Bad Records",
    description:
      "Reference implementation of the CMS 10-digit National Provider Identifier Luhn check-digit algorithm with prefix 80840 in zero-dependency Node.js.",
    summary:
      "Typos in 10-digit NPI numbers silently pollute medical credentialing pipelines and waste enrichment fees. Prepending constant 80840 to the first 9 digits and computing the Luhn check digit catches 100% of single-digit errors offline.",
    faqs: [
      {
        q: "Why do US NPI numbers use the 80840 prefix in Luhn validation?",
        a: "CMS prefixes 80 (health applications) and 840 (United States country code) before the 9-digit identifier so NPIs remain globally unique under ISO/IEC 7812.",
      },
      {
        q: "Can I run the NPI Luhn validator locally without calling any API?",
        a: "Yes. Run npx -y github:gewenbo01-debug/medpulse-x402 --npi 1003000126 or inspect the $19 self-hosted kit.",
      },
    ],
  },
  {
    slug: "providersignal-vs-medpulse-x402-cost-comparison",
    title: "MedPulse x402 vs $0.10/Call Healthcare & Dental Enrichment APIs",
    description:
      "Compare per-call Base USDC pricing, NPI + OpenFDA + ClinicalTrials coverage, MCP stdio tooling & $19 self-hosted source kits.",
    summary:
      "Legacy healthcare provider APIs charge $0.10 per NPI lookup without FDA recall or clinical trial context. MedPulse delivers NPPES + OpenFDA + ClinicalTrials.gov v2 at $0.002-$0.003 per call—33x to 50x lower cost—plus a $19 self-hosted 8-file Node.js kit.",
    faqs: [
      {
        q: "How can teams eliminate per-call healthcare API fees completely?",
        a: "Unlock the $19 MedPulse Data Kit ZIP (8 zero-dependency Node.js modules) via 5-chain USDC/USDT or PayPal, or unlock all 67 kits for $59 at sovereign-ai.psyverse.fun.",
      },
      {
        q: "Does MedPulse include free sample previews?",
        a: "Yes. /api/sample/npi, /api/sample/fda, /api/sample/trials, and /api/sample-kit return HTTP 200 immediately.",
      },
    ],
  },
];
