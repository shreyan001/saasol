# Design
- Steward, agent key, period length and mint are copied from the escrow Product and ProtocolConfig at init (accounts are owner-checked as escrow accounts).
- Pure rules in `logic.rs`: burst cap 120%, dampener 15%, reserve 2 periods, review lock 604,800 s, period roll.
- The agent key = escrow `enclave_signer`. Rotating it needs a re-init or a later `set_agent` (open).
