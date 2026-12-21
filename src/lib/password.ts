import "server-only";

import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const N = 32768;
const r = 8;
const p = 1;
const keyLength = 64;
const options: ScryptOptions = { N, r, p, maxmem: 64 * 1024 * 1024 };

function deriveKey(password: string, salt: Buffer, length: number, parameters: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, length, parameters, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt, keyLength, options);
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  try {
    const [algorithm, nValue, rValue, pValue, saltValue, hashValue] = encoded.split("$");
    if (algorithm !== "scrypt" || !saltValue || !hashValue) return false;
    const parameters: ScryptOptions = {
      N: Number(nValue),
      r: Number(rValue),
      p: Number(pValue),
      maxmem: 64 * 1024 * 1024,
    };
    if (!parameters.N || !parameters.r || !parameters.p) return false;
    const expected = Buffer.from(hashValue, "base64");
    const actual = await deriveKey(password, Buffer.from(saltValue, "base64"), expected.length, parameters);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
