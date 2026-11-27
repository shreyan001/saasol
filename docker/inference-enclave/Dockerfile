# Hardened Docker scaffold for SASSOL Confidential Inference Enclave
# Compatible with:
#   1. Local Devnet development (TEE_ATTESTATION_MODE=devnet-sim)
#   2. Solana Confidential Compute sidecar (Intel TDX / AMD SEV-SNP / GCP Confidential Space)
#   3. Phala Cloud CVM (`phala deploy -c docker/docker-compose.yml`)
#   4. Akash Confidential Compute

FROM node:22-alpine AS base

RUN apk add --no-cache ca-certificates wget

WORKDIR /app

# Non-root enclave user for minimal attack surface
RUN addgroup -S enclave && adduser -S enclave -G enclave

# Lane I (M3A) will replace this placeholder with the built `agent/` bundle
COPY --chown=enclave:enclave package*.json* ./

RUN cat <<'EOF' > /app/health-stub.mjs
import http from "node:http";

const port = Number(process.env.PORT || 8787);
const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        status: "scaffold-ready",
        service: "sassol-inference-enclave",
        mode: process.env.TEE_ATTESTATION_MODE || "devnet-sim",
        note: "Replace with Lane I M3A agent bundle (attestation + heartbeat + x402 gateway)",
      })
    );
    return;
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "Not implemented yet — complete M3A" }));
});

server.listen(port, "0.0.0.0", () => {
  console.log(`[sassol-enclave] listening on :${port}`);
});
EOF

USER enclave

EXPOSE 8787

CMD ["node", "/app/health-stub.mjs"]
