# Country-risk contextual evidence

Status: research-only. This layer is intentionally outside the Country Risk
v3 headline score.

The export contract covers eight requested context families for every country
page jurisdiction:

- organised crime;
- fraud and cybercrime;
- terrorism and proliferation financing;
- trafficking;
- financial secrecy and offshore exposure;
- tax cooperation;
- political stability and conflict; and
- beneficial ownership.

Context 1.1 uses the source-linked countryEvidenceSnapshot.json, existing
FATF controls, EU tax Annex I and II, WGI and Open Ownership. See
[December release notes](./2026-12-27-evidence.md) for scope and review gates.
Treaty commitments and prevention measures are not crime incidence.
The 1.0 research files in this folder are historical; the running model
reads neither of them. Public pages, registered exports and the country
API use buildCountryRiskContext. Additional publications are separate
from the eight factor rows.

UNODC detected/reported cases describe administrative visibility and detection
capacity. They must not be translated into prevalence, low risk, or no crime.
Likewise, an offshore classification is not evidence of secrecy or misconduct.

Unavailable values are `null`, not zero. Every row has `scored: false`, and the
export contains a publication guard prohibiting import into headline scoring.

Generate the deterministic research artifacts with:

```bash
npm run country-risk:context
```

This regenerates the factor-only research exports beside this document.
It is not an ingestion step or an approval command.
