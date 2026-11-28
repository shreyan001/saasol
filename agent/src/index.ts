import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { loadAgentConfig, type AgentConfig } from './config.js';

export interface EnclaveHealthResponse {
  readonly status: 'scaffold-ready';
  readonly service: 'sassol-inference-enclave';
  readonly enclavePubkey: string | null;
  readonly attestationPda: string | null;
  readonly hardwareType: 'intel-tdx' | 'amd-sev-snp' | 'sim';
  readonly ccVerified: boolean;
  readonly mode: 'live' | 'devnet-sim';
  readonly escrowProgramId: string;
}

export function buildHealthPayload(config: AgentConfig): EnclaveHealthResponse {
  const isLiveHardware =
    config.teeAttestationMode === 'tdx' || config.teeAttestationMode === 'sev-snp';

  return {
    status: 'scaffold-ready',
    service: 'sassol-inference-enclave',
    enclavePubkey: null,
    attestationPda: null,
    hardwareType:
      config.teeAttestationMode === 'tdx'
        ? 'intel-tdx'
        : config.teeAttestationMode === 'sev-snp'
          ? 'amd-sev-snp'
          : 'sim',
    ccVerified: false,
    mode: isLiveHardware ? 'live' : 'devnet-sim',
    escrowProgramId: config.escrowProgramId,
  };
}

/**
 * Creates the M1 baseline HTTP server for the confidential inference enclave.
 */
export function createEnclaveServer(config: AgentConfig): http.Server {
  return http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(buildHealthPayload(config)));
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not implemented yet — complete M3A' }));
  });
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const config = loadAgentConfig();
  const server = createEnclaveServer(config);
  server.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[sassol-agent] M1 enclave scaffold listening on :${config.port} (mode=${config.teeAttestationMode})`
    );
  });
}
