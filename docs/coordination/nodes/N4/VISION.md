# Vision: N4 user-wiring
<!-- vision: derived-draft 2026-11-28 from VISION.md, INTEGRATION-CONTRACT; NOT author-approved. Lane agents run /vision in delta mode with this file as baseline and propose lines to Shreyan; they never approve. -->

`N4 user-wiring` exists so that consumers can connect their wallets, fund escrow agreements, manage active subscriptions, and trigger refunds seamlessly.
It owns exactly one thing: subscriber client flows on `/user/onboarding` (01), subscribe panel on `/listings/<slug>` (04), and `/user/dashboard` (05).
## What it is for
It provides `WalletGate`, `SubscribeButton`, `AgreementStatus`, and `AgreementActions`.
It builds v1 transactions using Codama instruction builders and sends them through `web/lib/send-tx.ts`.
It displays real-time period progress, heartbeat liveness, and 1-click refund triggers for abandoned products.
## What it refuses to become
It is not a complex custody wallet: it delegates signing to standard Solana wallets.
It never exposes raw unhandled RPC errors: errors are mapped through SPEC §2.4 friendly user messages.
It never uses deprecated `@solana/web3.js` v1 libraries.
## Acceptance policy
A change aligns when it simplifies user checkout, improves transaction status feedback, or enhances refund transparency.
A change should be resisted when it introduces dark patterns, unhandled error states, or direct unvalidated RPC calls.
