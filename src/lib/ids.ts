import * as Crypto from 'expo-crypto';

/** A random unique id, also used later as the idempotency key when syncing to the backend. */
export function newId(): string {
  return Crypto.randomUUID();
}
