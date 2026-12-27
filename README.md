# MedPulse x402 · 美国医疗 NPI / OpenFDA / 临床试验情报网关

[![MedPulse x402 Badge](https://med.psyverse.fun/badge.svg)](https://med.psyverse.fun)
[![Glama MCP Connector](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/medpulse-x402/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/medpulse-x402)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-medpulse-x402-7a2aaa38/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-medpulse-x402-7a2aaa38)


Zero-API-key US Healthcare Provider NPI Registry (CMS NPPES v2.1 + exact ISO/IEC 7812 Luhn `80840` validation), OpenFDA Drug Labels/Recalls/FAERS Adverse Events, and NIH ClinicalTrials.gov v2 Biotech Pipeline API via Base USDC **x402** and **MCP** (`Streamable HTTP` + local `stdio`).

## Links

- **Live:** [med.psyverse.fun](https://med.psyverse.fun)
- **MCP Endpoint:** `https://med.psyverse.fun/mcp`
- **GitHub:** [github.com/gewenbo01-debug/medpulse-x402](https://github.com/gewenbo01-debug/medpulse-x402)
- **All 67 Kits ($59 Bundle):** [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)

## Paid x402 Endpoints (Base USDC · `eip155:8453`)

| Endpoint | Price | Purpose |
| :--- | :--- | :--- |
| `GET/POST /api/med/npi` | `$0.002` | Official CMS NPPES v2.1 provider/dental/clinic lookup + ISO 80840 Luhn check |
| `GET/POST /api/med/fda` | `$0.002` | OpenFDA drug SPL labels, Class I-III recalls & FAERS reaction counts |
| `GET/POST /api/med/trials` | `$0.003` | NIH ClinicalTrials.gov v2 biotech pipeline search & completion dates |

## CLI & Local stdio MCP

```bash
npx -y github:gewenbo01-debug/medpulse-x402 --stdio
npx -y github:gewenbo01-debug/medpulse-x402 --npi 1003000126
npx -y github:gewenbo01-debug/medpulse-x402 --fda semaglutide
npx -y github:gewenbo01-debug/medpulse-x402 --trials obesity semaglutide
```

## About

Part of the [Psyverse](https://psyverse.fun) portfolio by [Gewenbo](https://psyverse.fun). Support via [psyverse.fun/payment](https://psyverse.fun/payment).
