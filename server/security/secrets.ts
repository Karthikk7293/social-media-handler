import "server-only";
import { decryptWith, encryptWith, parseKey } from "./crypto";
import { config } from "../env";

function key(): Buffer {
  const raw = config().tokenEncryptionKey;
  if (!raw) throw new Error("TOKEN_ENCRYPTION_KEY is not set");
  return parseKey(raw);
}

export function encryptSecret(plaintext: string): string {
  return encryptWith(key(), plaintext);
}

export function decryptSecret(payload: string): string {
  return decryptWith(key(), payload);
}
