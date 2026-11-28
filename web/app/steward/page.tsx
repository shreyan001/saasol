'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ContractMode,
  DEFAULT_DEMO_GRACE_SECS,
  DEFAULT_DEMO_PERIOD_SECS,
  ListingArchetype,
  ProductStatus,
} from '@sassol/shared';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { useClient } from '@solana/react';
import type { AppClient } from '@/app/providers';
import { formatUsdcFromAtomic } from '@/lib/catalog';
import {
  buildDeclareAbandonedTxPreview,
  buildRegisterProductTxPreview,
  computeSha256Hex,
  type TxPreviewResult,
} from '@/lib/escrow-tx';
import { useVaultStore } from '@/lib/vault-store';

export default function StewardPage() {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const { products, registerProduct, declareProductAbandoned } = useVaultStore();

  const [name, setName] = useState('CipherDocs Private Knowledge');
  const [tagline, setTagline] = useState(
    'Zero-retention AI doc search anchored to a Solana Confidential Compute enclave.'
  );
  const [archetype, setArchetype] = useState<ListingArchetype>(
    ListingArchetype.ProprietaryAttested
  );
  const [launchAsPreLaunch, setLaunchAsPreLaunch] = useState<boolean>(true);
  const [priceUsdc, setPriceUsdc] = useState<string>('15');
  const [periodSecs, setPeriodSecs] = useState<number>(DEFAULT_DEMO_PERIOD_SECS);
  const [graceSecs, setGraceSecs] = useState<number>(DEFAULT_DEMO_GRACE_SECS);
  const [openSourcePledgeSubs, setOpenSourcePledgeSubs] = useState<number>(500);
  const [openBiddingEnabled, setOpenBiddingEnabled] = useState<boolean>(false);
  const [enclaveSigner, setEnclaveSigner] = useState<string>(
    'Enc5cPh7jKl9mNp2qRs5tUv8wXy1zAb3cDe6fGh9jKl2'
  );
  const [walkawayBundleUri, setWalkawayBundleUri] = useState<string>(
    'ipfs://bafybeicipherdocswalkawayv1'
  );
  const [dataCollected, setDataCollected] = useState<string>(
    'Client-encrypted markdown chunks only; zero plaintext retention.'
  );
  const [deploymentTarget, setDeploymentTarget] = useState<string>(
    'Intel TDX Confidential Space (Solana CC Beta)'
  );
  const [breachRemedy, setBreachRemedy] = useState<string>(
    'Automatic pro-rata + 20% contingency refund on missed heartbeat or deadline.'
  );

  const [computedSha256, setComputedSha256] = useState<string>('');
  const [txPreview, setTxPreview] = useState<TxPreviewResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmAbandonId, setConfirmAbandonId] = useState<number | null>(null);

  const supportsV1 = connected?.supportedTransactionVersions.has(1) ?? true;
  const stewardAddress = connected
    ? String(connected.account.address)
    : '7xK9pLm3vQ8rTn2wYb5cFd1sHj4kMn6pQr8sTu2vWx9A';

  const canonicalAgreementJson = useMemo(
    () =>
      JSON.stringify({
        name,
        archetype,
        dataCollected,
        deploymentTarget,
        zeroTrainingGuaranteed: true,
        breachRemedy,
        openSourcePledgeSubs,
      }),
    [
      name,
      archetype,
      dataCollected,
      deploymentTarget,
      breachRemedy,
      openSourcePledgeSubs,
    ]
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hex = await computeSha256Hex(canonicalAgreementJson);
      if (!cancelled) {
        setComputedSha256(hex);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canonicalAgreementJson]);

  const totalStewardEstUsdc = products.reduce(
    (sum, p) => sum + Math.round(p.tvlUsdc * 0.475),
    0
  );
  const totalOpsReserveUsdc = products.reduce((sum, p) => sum + p.opsReserveUsdc, 0);
  const totalContingencyUsdc = products.reduce(
    (sum, p) => sum + p.contingencyReserveUsdc,
    0
  );

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Math.max(1, Number(priceUsdc) || 10);
    const priceAtomic = BigInt(Math.round(numericPrice * 1_000_000));
    const nextProductId = products.reduce((max, p) => Math.max(max, p.productId), 0) + 1;
    const launchDeadlineTs = launchAsPreLaunch
      ? Math.floor(Date.now() / 1000) + 14 * 24 * 3600
      : 0;

    const preview = await buildRegisterProductTxPreview({
      nextProductId,
      stewardAddress,
      enclaveSignerAddress: enclaveSigner,
      archetype,
      pricePerPeriodAtomic: priceAtomic,
      periodSecs,
      graceSecs,
      launchDeadlineTs,
      openSourcePledgeSubs,
      openBiddingEnabled,
      dataFlowHashHex: computedSha256,
      agreementUri: `ipfs://agreement-${computedSha256.slice(0, 16)}`,
      walkawayBundleUri,
      supportsV1,
    });
    setTxPreview(preview);

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    registerProduct({
      slug: slug || `product-${nextProductId}`,
      name: name.trim(),
      tagline: tagline.trim(),
      category:
        archetype === ListingArchetype.ProprietaryAttested
          ? 'Proprietary Attested'
          : 'Steward OSS',
      archetype,
      supportedModes: launchAsPreLaunch
        ? [ContractMode.PreLaunchBet, ContractMode.YearlyEscrow, ContractMode.RecurringEscrow]
        : [ContractMode.RecurringEscrow, ContractMode.YearlyEscrow, ContractMode.LifetimeDeal],
      defaultMode: launchAsPreLaunch
        ? ContractMode.PreLaunchBet
        : ContractMode.RecurringEscrow,
      status: launchAsPreLaunch ? ProductStatus.PreLaunch : ProductStatus.Active,
      steward: stewardAddress,
      stewardName: connected
        ? `${stewardAddress.slice(0, 6)}…${stewardAddress.slice(-4)}`
        : 'Devnet Steward Preview',
      enclaveSigner,
      enclaveAttestationPda: `CCpda${nextProductId}11111111111111111111111111111111`,
      teeVerified: true,
      hardwareLabel: 'Intel TDX · Solana CC Beta',
      pricePerPeriodAtomic: priceAtomic,
      defaultPeriods: 6,
      periodSecs,
      graceSecs,
      launchDeadlineTs,
      openSourcePledgeSubs,
      committedSubscriptions: 0,
      openBiddingEnabled,
      upvotes: 1,
      heartbeatStreak: 0,
      tvlUsdc: 0,
      opsReserveUsdc: 0,
      contingencyReserveUsdc: 0,
      walkawayBundleUri,
      walkawayComposeYaml: `services:\n  ${slug || 'sassol-app'}:\n    image: ghcr.io/sassol-labs/${slug || 'app'}:latest\n    environment:\n      - ZERO_TRAINING=true\n`,
      dataFlow: {
        sha256Hash: computedSha256,
        agreementUri: `ipfs://agreement-${computedSha256.slice(0, 16)}`,
        dataCollected,
        deploymentTarget,
        zeroTrainingGuaranteed: true,
        breachRemedy,
        retentionWindow: 'Volatile RAM purge after response',
      },
      previewStage: 'Devnet Preview',
    });

    setStatusMessage(
      `Registered "${name}" (#${nextProductId}) with deterministic DataFlow SHA-256 ${computedSha256.slice(0, 14)}… — visible now on Catalog (/).`
    );
  };

  const handleDeclareAbandoned = async (productId: number, productName: string) => {
    const preview = await buildDeclareAbandonedTxPreview({
      productId,
      stewardAddress,
      reasonCode: 1,
      supportsV1,
    });
    setTxPreview(preview);
    declareProductAbandoned(productId);
    setConfirmAbandonId(null);
    setStatusMessage(
      `Killswitch triggered for "${productName}" (#${productId}). ProductStatus set to Abandoned; pro-rata + 20% contingency refunds unlocked in Vault (/me).`
    );
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
      {/* Telemetry Header */}
      <section className="border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">
              Builder &amp; Steward Console · 47.5 / 30 / 20 Vault Telemetry
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Register Products, Anchor Data-Flow Hashes &amp; Manage Reserves
            </h1>
          </div>
          <span className="border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-xs">
            Steward: {stewardAddress.slice(0, 6)}…{stewardAddress.slice(-4)}
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Steward Revenue Share (47.5%)
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              ${totalStewardEstUsdc.toLocaleString('en-US')}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
              Unlocked per verified TEE heartbeat
            </p>
          </div>
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
              OpsVault Reserve (30.0%)
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--accent)]">
              ${totalOpsReserveUsdc.toLocaleString('en-US')}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
              120% burst cap · ±15% dampener · x402 inference
            </p>
          </div>
          <div className="border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
              ContingencyVault Pool (20.0%)
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--verified)]">
              ${totalContingencyUsdc.toLocaleString('en-US')}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
              Refund buffer &amp; ≤20% governance grants
            </p>
          </div>
        </div>
      </section>

      {statusMessage ? (
        <div className="border border-[var(--verified)] bg-[var(--verified-soft)] px-4 py-3 font-mono text-xs text-[var(--verified)]">
          {statusMessage}
        </div>
      ) : null}

      <section className="grid gap-6 lg:grid-cols-12">
        {/* Product Registration Form */}
        <form
          onSubmit={handleRegisterSubmit}
          className="space-y-4 border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-7"
        >
          <div className="border-b border-[var(--border)] pb-3">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
              Register Product &amp; Compute DataFlowAgreement Hash
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Product Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Listing Archetype
              </label>
              <select
                value={archetype}
                onChange={(e) => setArchetype(e.target.value as ListingArchetype)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs"
              >
                <option value={ListingArchetype.ProprietaryAttested}>
                  ProprietaryAttested (Closed IP + TEE)
                </option>
                <option value={ListingArchetype.StewardManagedOSS}>
                  StewardManagedOSS (Open-Source + Ops)
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
              Tagline
            </label>
            <input
              type="text"
              required
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Price (USDC)
              </label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={priceUsdc}
                onChange={(e) => setPriceUsdc(e.target.value)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Period (sec)
              </label>
              <input
                type="number"
                min="10"
                value={periodSecs}
                onChange={(e) => setPeriodSecs(Number(e.target.value) || 60)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Grace (sec)
              </label>
              <input
                type="number"
                min="10"
                value={graceSecs}
                onChange={(e) => setGraceSecs(Number(e.target.value) || 30)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                OSS Pledge Subs
              </label>
              <input
                type="number"
                min="0"
                value={openSourcePledgeSubs}
                onChange={(e) => setOpenSourcePledgeSubs(Number(e.target.value) || 0)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Enclave Signer Pubkey
              </label>
              <input
                type="text"
                value={enclaveSigner}
                onChange={(e) => setEnclaveSigner(e.target.value)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">
                Walkaway Bundle URI (≤128B)
              </label>
              <input
                type="text"
                maxLength={128}
                value={walkawayBundleUri}
                onChange={(e) => setWalkawayBundleUri(e.target.value)}
                className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              DataFlowAgreement Terms (Hashed Live via WebCrypto SHA-256)
            </p>
            <input
              type="text"
              value={dataCollected}
              onChange={(e) => setDataCollected(e.target.value)}
              placeholder="Data collected"
              className="w-full border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={deploymentTarget}
              onChange={(e) => setDeploymentTarget(e.target.value)}
              placeholder="Deployment target"
              className="w-full border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={breachRemedy}
              onChange={(e) => setBreachRemedy(e.target.value)}
              placeholder="Breach remedy"
              className="w-full border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs"
            />
            <div className="pt-1 font-mono text-[11px]">
              <span className="text-[var(--muted)]">SHA-256 Digest: </span>
              <span className="break-all font-semibold text-[var(--verified)]">
                {computedSha256 || 'Computing…'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={launchAsPreLaunch}
                onChange={(e) => setLaunchAsPreLaunch(e.target.checked)}
              />
              Pre-Launch Bet Window (14d)
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={openBiddingEnabled}
                onChange={(e) => setOpenBiddingEnabled(e.target.checked)}
              />
              Enable OSS Open-Bidding
            </label>
          </div>

          <button
            type="submit"
            className="w-full cursor-pointer border border-[var(--ink)] bg-[var(--ink)] py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[var(--accent)]"
          >
            Anchor Product &amp; Generate register_product PDA Tx →
          </button>
        </form>

        {/* Managed Listings + Killswitch */}
        <div className="space-y-4 lg:col-span-5">
          <div className="border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="border-b border-[var(--border)] pb-3 font-mono text-xs font-semibold uppercase tracking-wider">
              Managed Products &amp; Emergency Killswitch
            </h2>

            <ul className="mt-3 divide-y divide-[var(--border)]">
              {products.map((p) => (
                <li key={p.productId} className="space-y-2 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{p.name}</p>
                      <p className="font-mono text-[10px] text-[var(--muted)]">
                        #{p.productId} · {p.status} · {formatUsdcFromAtomic(p.pricePerPeriodAtomic)} USDC / {p.periodSecs}s
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums">
                      TVL ${p.tvlUsdc.toLocaleString('en-US')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="text-[var(--muted)]">
                      Ops ${p.opsReserveUsdc} · Cont ${p.contingencyReserveUsdc}
                    </span>

                    {p.status === ProductStatus.Abandoned ? (
                      <span className="border border-red-700 bg-red-50 px-2 py-0.5 text-[10px] text-red-700">
                        Abandoned
                      </span>
                    ) : confirmAbandonId === p.productId ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeclareAbandoned(p.productId, p.name)}
                          className="cursor-pointer border border-red-700 bg-red-700 px-2 py-0.5 text-[10px] text-white"
                        >
                          Confirm Killswitch
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAbandonId(null)}
                          className="cursor-pointer border border-[var(--border)] px-2 py-0.5 text-[10px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmAbandonId(p.productId)}
                        className="cursor-pointer border border-red-700 bg-white px-2 py-0.5 text-[10px] text-red-700 hover:bg-red-50"
                      >
                        declare_abandoned
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {txPreview ? (
            <div className="border border-[var(--border)] bg-[var(--surface)] p-4 font-mono text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase">
                  @solana/kit {txPreview.instructionName} Preview ({txPreview.txVersion === 1 ? 'v1' : 'v0'})
                </span>
                <span className="tabular-nums text-[var(--muted)]">
                  {txPreview.byteSize} / {txPreview.maxBytes}B
                </span>
              </div>
              <p className="mt-1 text-[10px] text-[var(--muted)]">{txPreview.previewNote}</p>
              <dl className="mt-2 space-y-1 text-[10px] text-[var(--muted)]">
                <div className="truncate">
                  Product PDA: <span className="text-[var(--ink)]">{txPreview.pdas.product}</span>
                </div>
                <div className="truncate">
                  OpsVault PDA: <span className="text-[var(--ink)]">{txPreview.pdas.opsVault}</span>
                </div>
                <div className="truncate">
                  Contingency PDA:{' '}
                  <span className="text-[var(--ink)]">{txPreview.pdas.contingencyVault}</span>
                </div>
              </dl>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
