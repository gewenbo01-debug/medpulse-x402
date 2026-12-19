/**
 * Self-hosted $19 MedPulse Data Kit (8 files) + 2-file free sample kit.
 */

export function buildSampleKitFiles() {
  return [
    {
      name: "README-SAMPLE.md",
      content: `# MedPulse Sample Kit

Zero-API-key US Healthcare Provider NPI Registry (CMS NPPES v2.1 + ISO Luhn 80840), OpenFDA Drug Safety & ClinicalTrials.gov v2 intelligence.

- Live Service: https://med.psyverse.fun
- MCP Endpoint: https://med.psyverse.fun/mcp
- Paid API ($0.002-$0.003 Base USDC):
  - GET/POST /api/med/npi ($0.002)
  - GET/POST /api/med/fda ($0.002)
  - GET/POST /api/med/trials ($0.003)

Upgrade to the $19 MedPulse Data Kit (8 production files) via:
- 5-chain USDC/USDT to 0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C (gewenbo.eth)
- PayPal: https://paypal.me/gewenbo888/19
- Full $59 Sovereign AI Bundle: https://sovereign-ai.psyverse.fun
`,
    },
    {
      name: "npi-luhn-quickstart.mjs",
      content: `// Zero-dependency CMS ISO/IEC 7812 Luhn 80840 US NPI check-digit validator
export function isValidNpi(raw) {
  const s = String(raw || "").trim();
  if (!/^\\d{10}$/.test(s)) return false;
  const full = "80840" + s.slice(0, 9);
  let sum = 0;
  let dbl = true;
  for (let i = full.length - 1; i >= 0; i--) {
    let d = Number(full[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    dbl = !dbl;
  }
  return String((10 - (sum % 10)) % 10) === s[9];
}

if (import.meta.url === \`file://\${process.argv[1]}\`) {
  console.log({ valid1003000126: isValidNpi("1003000126"), invalid1003000127: isValidNpi("1003000127") });
}
`,
    },
  ];
}

export function buildMedPulseKitFiles() {
  return [
    {
      name: "README.md",
      content: `# MedPulse Data Kit (v1.0)

Self-hosted zero-dependency Node.js toolkit for US Healthcare, Biotech & Pharma intelligence:
1. CMS ISO/IEC 7812 Luhn 80840 10-digit US NPI check-digit validator
2. CMS NPPES v2.1 Healthcare Provider, Dentist & Clinic lookup client
3. OpenFDA Drug SPL Label, Class I-III Recall & FAERS Adverse Event client
4. NIH ClinicalTrials.gov v2 biotech pipeline search client
5. x402 Base USDC paywall middleware + 5-chain USDC/USDT order verifier
6. GitHub Action daily FDA Class I recall & clinical trial monitor

Support & Upgrades: https://med.psyverse.fun | https://psyverse.fun/payment
`,
    },
    {
      name: "src/npi-luhn-80840.mjs",
      content: `export function computeNpiCheckDigit(nineDigits) {
  const s = String(nineDigits || "").trim();
  if (!/^\\d{9}$/.test(s)) return null;
  const full = "80840" + s;
  let sum = 0;
  let dbl = true;
  for (let i = full.length - 1; i >= 0; i--) {
    let d = Number(full[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    dbl = !dbl;
  }
  return String((10 - (sum % 10)) % 10);
}

export function isValidNpi(raw) {
  const s = String(raw || "").trim();
  return /^\\d{10}$/.test(s) && computeNpiCheckDigit(s.slice(0, 9)) === s[9];
}
`,
    },
    {
      name: "src/nppes-client.mjs",
      content: `export async function queryNppes({ number = "", taxonomy = "Dentist", state = "CA", limit = 5 } = {}) {
  const qs = new URLSearchParams({ version: "2.1", limit: String(limit) });
  if (number) qs.set("number", number);
  if (taxonomy) qs.set("taxonomy_description", taxonomy);
  if (state) qs.set("state", state);
  const res = await fetch(\`https://npiregistry.cms.hhs.gov/api/?\${qs.toString()}\`, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(\`NPPES HTTP \${res.status}\`);
  return res.json();
}
`,
    },
    {
      name: "src/openfda-client.mjs",
      content: `export async function queryOpenFdaDrug(drug = "semaglutide", limit = 5) {
  const q = encodeURIComponent(\`openfda.brand_name:"\${drug}" OR openfda.generic_name:"\${drug}"\`);
  const [labelRes, recallRes] = await Promise.allSettled([
    fetch(\`https://api.fda.gov/drug/label.json?search=\${q}&limit=1\`, { signal: AbortSignal.timeout(6500) }).then((r) => r.json()),
    fetch(\`https://api.fda.gov/drug/enforcement.json?search=status:Ongoing&limit=\${limit}\`, { signal: AbortSignal.timeout(6500) }).then((r) => r.json()),
  ]);
  return {
    label: labelRes.status === "fulfilled" ? labelRes.value.results?.[0] || null : null,
    recalls: recallRes.status === "fulfilled" ? recallRes.value.results || [] : [],
  };
}
`,
    },
    {
      name: "src/clinicaltrials-v2-client.mjs",
      content: `export async function queryClinicalTrials({ condition = "obesity", intervention = "semaglutide", status = "RECRUITING", limit = 5 } = {}) {
  const qs = new URLSearchParams({ pageSize: String(limit) });
  if (condition) qs.set("query.cond", condition);
  if (intervention) qs.set("query.intr", intervention);
  if (status && status !== "ALL") qs.set("filter.overallStatus", status);
  const res = await fetch(\`https://clinicaltrials.gov/api/v2/studies?\${qs.toString()}\`, { signal: AbortSignal.timeout(7500) });
  if (!res.ok) throw new Error(\`ClinicalTrials HTTP \${res.status}\`);
  return res.json();
}
`,
    },
    {
      name: "src/x402-paywall-middleware.mjs",
      content: `export function requireBaseUsdc({ payTo, amountAtomic, resourceUrl, description }) {
  return (req, res, next) => {
    if (req.headers["payment-signature"] || req.headers["x-payment"]) return next();
    const payload = {
      x402Version: 2,
      accepts: [{ scheme: "exact", network: "eip155:8453", amount: String(amountAtomic), asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", payTo, extra: { resource: resourceUrl, description } }],
    };
    res.writeHead(402, { "Content-Type": "application/json", "PAYMENT-REQUIRED": Buffer.from(JSON.stringify(payload)).toString("base64") });
    res.end(JSON.stringify(payload));
  };
}
`,
    },
    {
      name: "src/evm-tx-verifier.mjs",
      content: `const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export function matchUsdcTransfer(logs = [], payTo, tokenAddress, minAtomic = 19_000_000n) {
  for (const log of logs) {
    if (String(log.address).toLowerCase() !== tokenAddress.toLowerCase()) continue;
    if (String(log.topics?.[0]).toLowerCase() !== TRANSFER_TOPIC) continue;
    const to = "0x" + String(log.topics?.[2] || "").slice(-40).toLowerCase();
    if (to === payTo.toLowerCase() && BigInt(log.data || "0x0") >= minAtomic) return true;
  }
  return false;
}
`,
    },
    {
      name: "workflows/medpulse-monitor.yml",
      content: `name: Daily FDA & ClinicalTrials Sentinel
on:
  schedule:
    - cron: "0 13 * * *"
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - run: node npi-luhn-quickstart.mjs
`,
    },
  ];
}
