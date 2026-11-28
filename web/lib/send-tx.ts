import {
  type Address,
  type Instruction,
  createTransactionMessage,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  appendTransactionMessageInstruction,
  compileTransaction,
  getBase64EncodedWireTransaction,
  blockhash,
  pipe,
} from '@solana/kit';

export interface SendTxOptions {
  feePayer: Address;
  instructions: Instruction | Instruction[];
  latestBlockhash?: { blockhash: string; lastValidBlockHeight: bigint };
}

const ERROR_MAP: Record<number, string> = {
  6000: 'Invalid protocol fee or reserve basis points',
  6001: 'Arithmetic calculation overflow',
  6002: 'Product is not in Active status',
  6003: 'Funded periods must be between 1 and 12',
  6004: 'Heartbeat missed or out of sequence',
  6005: 'Period release blocked: heartbeat not posted',
  6006: 'Refund eligibility criteria not met',
  6007: 'Agreement has already been refunded',
  6008: 'Signer lacks authority for this operation',
  6009: 'Product has been permanently Abandoned',
};

export function mapProgramError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = String(error.message);
    const codeMatch = msg.match(/custom program error: (0x[0-9a-fA-F]+|\d+)/);
    if (codeMatch && codeMatch[1]) {
      const code = codeMatch[1].startsWith('0x')
        ? parseInt(codeMatch[1], 16)
        : parseInt(codeMatch[1], 10);
      if (ERROR_MAP[code]) {
        return ERROR_MAP[code];
      }
    }
    return msg;
  }
  return 'Transaction simulation or submission failed';
}

export function buildV1Transaction(options: SendTxOptions): {
  wireTransactionBase64: string;
} {
  const ixs = Array.isArray(options.instructions)
    ? options.instructions
    : [options.instructions];

  const bh = options.latestBlockhash?.blockhash
    ? blockhash(options.latestBlockhash.blockhash)
    : blockhash('11111111111111111111111111111111');
  const lastValid = options.latestBlockhash?.lastValidBlockHeight ?? 0n;

  let baseMessage: any = pipe(
    createTransactionMessage({ version: 1 }),
    (m) => setTransactionMessageFeePayer(options.feePayer, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: bh, lastValidBlockHeight: lastValid },
        m
      )
  );

  for (const ix of ixs) {
    baseMessage = appendTransactionMessageInstruction(ix, baseMessage);
  }

  const compiled = compileTransaction(baseMessage);
  const wireTransactionBase64 = getBase64EncodedWireTransaction(compiled);

  return { wireTransactionBase64 };
}
