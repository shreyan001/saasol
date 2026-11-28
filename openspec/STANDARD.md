# OpenSpec standard (Stillworks Solana)

**TL;DR:** Every change lives in `openspec/changes/<name>/` with `proposal.md`, `design.md` and `tasks.md`, names one node id, links its requirement patches, and ticks tasks only with evidence and a commit SHA. Decisions are ADRs in `openspec/adr/`. Behaviour is settled in the spec before building. Updated 2026-11-28 14:00 IST (Engineering Lead). The comms side (PROVIDES, REQUIRES, CHANGELOG, ACK, waves) is in `stillworks-solana/docs/coordination/STANDARD.md`.

## Folder layout
| Path | Content |
|---|---|
| `openspec/specs/` | Canonical, normative specs (today `escrow-core.md`, SPEC-ESCROW-001) |
| `openspec/changes/<name>/` | One folder per change: `proposal.md`, `design.md`, `tasks.md` (and optional `specs/` deltas) |
| `openspec/archive/` | Finished changes, moved only when all tasks are ticked with evidence |
| `openspec/adr/NNNN-<slug>.md` | Architecture and decision records (Status, Context, Decision, Consequences, Source and date) |
| `docs/evidence/wave-<N>/<node>.md` | Gate output committed with `tested-sha` |

## Rules
1. **One node per change.** The first lines of `proposal.md` are `Node: N#`, `Lane: L# or none`, `Branch:`, `RPs: RP-NNN, ... or none`, `Status:`. A lane that spans two nodes gets two changes.
2. **design.md is required.** A change without it is not mergeable. It links ADRs, lists the interfaces by PROVIDES version and states the test plan.
3. **Tasks are ticked with evidence.** `- [x] 2.1 Fix claim_refund - evidence: REQUIRE_SO=1 cargo test --manifest-path tests/litesvm/Cargo.toml @ abc1234`. No evidence, no tick. Unticked tasks keep a change out of `archive/`.
4. **Requirement patches.** A gap found while building is filed as `RP-NNN` (coordination/requirements). The change that implements it lists it in `RPs:` and its task list gets a task per affected note. An accepted RP is applied to every affected note in one commit.
5. **ADR folder.** Any decision that changes behaviour, stack or a constraint gets an ADR before building. Superseding an ADR adds a new one; old ones are never edited except their `Status:` line.
6. **Spec before build.** Product-behaviour conflicts are decided in the spec and an ADR first. Tests then lock the decided behaviour.
7. **Specs mirror the decided rules.** Current binding values: split 2.5/30/20/47.5 with the steward taking the remainder; at most 12 periods per subscription; release and refund permissionless; heartbeat by the agent key; killswitch by the steward; contingency refunded only when Abandoned or the launch deadline is missed; voting 3 points per platform per subscribed user; max 3 lanes.
8. **Check before merge.** From the repo root, bash: `for d in openspec/changes/*/; do for f in proposal.md design.md tasks.md; do test -f "$d$f" || echo "MISSING $d$f"; done; grep -q '^Node: N' "$d/proposal.md" || echo "NO NODE $d"; done`. PowerShell: `Get-ChildItem openspec/changes -Directory | ForEach-Object { foreach($f in 'proposal.md','design.md','tasks.md'){ if(-not (Test-Path "$($_.FullName)/$f")){ "MISSING $($_.Name)/$f" } } }`. Any output is a failure.
9. **Milestones M1 to M3B predate this standard.** Their evidence is the merge commits (c01aeb7 and earlier); they have no change folders.

## Roles
Engineering Lead writes and reviews changes and ADRs. A lane implements its change and ticks tasks. shreyan approves behaviour decisions and every merge to `main`.
