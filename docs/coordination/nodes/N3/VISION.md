# Vision: N3 developer-onboarding
<!-- vision: derived-draft 2026-11-28 from VISION.md, INTEGRATION-CONTRACT; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`N3 developer-onboarding` exists so that software stewards and builders can list their SaaS, publish transparent data-flow agreements, and manage ops cash flows.
It owns exactly one thing: developer onboarding and management on `/developer/onboarding` (06) and `/developer/dashboard` (07).
## What it is for
It provides `RegisterProductForm` and `StewardPayout` components.
It computes the SHA-256 hash of the canonical manifest (`sassol.manifest.yaml`) to anchor on-chain `DataFlowAgreement` proofs.
It enables setting subscription parameters, launch deadlines, and open-source pledge thresholds.
## What it refuses to become
It is not an arbitrary token fundraising dashboard: funding is escrow-locked against delivery.
It never bypasses on-chain registration requirements or hardcoded protocol parameters.
## Acceptance policy
A change aligns when it clarifies the steward's commitments, simplifies product registration, or provides transparent telemetry.
A change should be resisted when it weakens consumer refund guarantees or obscures operational costs.
