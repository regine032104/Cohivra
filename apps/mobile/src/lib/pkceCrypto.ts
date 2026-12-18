import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

// Supabase falls back to Math.random and plain PKCE without Web Crypto.
// Supply just the native primitives needed by its S256 flow on Hermes.
const cryptoApi = globalThis.crypto ?? {};
if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: cryptoApi, configurable: true });
if (!globalThis.crypto.getRandomValues) Object.assign(cryptoApi, { getRandomValues });
if (!globalThis.crypto.subtle) {
  Object.assign(cryptoApi, {
    subtle: {
      digest(algorithm: string, bytes: BufferSource) {
        if (algorithm !== 'SHA-256') throw new Error('Unsupported digest');
        return digest(CryptoDigestAlgorithm.SHA256, bytes);
      },
    },
  });
}
