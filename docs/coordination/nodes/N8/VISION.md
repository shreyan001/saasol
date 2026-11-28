# Vision: N8 sasol-agent
<!-- vision: derived-draft 2026-11-28 from VISION.md, INTEGRATION-CONTRACT; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`N8 sasol-agent` exists so that AI inference is provably confidential, data is never stored or trained on, and service liveness is anchored on Solana.
It owns exactly one thing: the TEE confidential inference service (`agent/`) and heartbeat crank.
## What it is for
It provides X25519 E2EE key exchange and AES-256-GCM confidential inference.
It implements x402 USDC metering and Ed25519 voucher verification.
It anchors periodic trace roots on-chain via signed heartbeat transactions.
It emits signed execution receipts for auditable ops budget draws.
## What it refuses to become
It is not a data harvester: it strictly enforces zero data retention and zero training.
It never fakes hardware TEE attestation: when running in dev/sim mode, it honestly declares `devnet-sim`.
It never runs autonomous unattended infinite timer loops.
## Acceptance policy
A change aligns when it strengthens prompt privacy, cryptographically ties inference to payment receipts, or improves heartbeat reliability.
A change should be resisted when it weakens confidential compute guarantees or bypasses metering.
