export const AUTH_COOKIE = "eduplan_session";
export const DEFAULT_SESSION_HOURS = 4;

export type AppRole = "ADMIN" | "TESTER" | "VIEWER";

export type AuthClaims = {
  sub: string;
  login: string;
  displayName: string;
  role: AppRole;
  mustChangePassword: boolean;
  sessionKey: string;
  jti: string;
  iat: number;
  exp: number;
  iss: "eduplan";
  aud: "eduplan-web";
};

function getAuthSecretBytes() {
  const value = process.env.AUTH_SECRET?.trim();
  if (!value || value.length < 32) throw new Error("AUTH_SECRET musi mieć co najmniej 32 znaki.");
  return new TextEncoder().encode(value);
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function hmacKey() {
  return crypto.subtle.importKey(
    "raw",
    getAuthSecretBytes(),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signAuthToken(claims: AuthClaims) {
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(), new TextEncoder().encode(payload));
  return `${payload}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export async function verifyAuthToken(token: string): Promise<AuthClaims> {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) throw new Error("Nieprawidłowy token.");
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(),
    base64UrlToBytes(signature),
    new TextEncoder().encode(payload),
  );
  if (!valid) throw new Error("Nieprawidłowy podpis tokenu.");
  const claims = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as AuthClaims;
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== "eduplan" || claims.aud !== "eduplan-web" || !claims.sub || !claims.jti || claims.exp <= now) {
    throw new Error("Token wygasł lub ma nieprawidłowe dane.");
  }
  if (!["ADMIN", "TESTER", "VIEWER"].includes(claims.role)) throw new Error("Nieprawidłowa rola.");
  return claims;
}

export function roleLevel(role: AppRole) {
  return role === "ADMIN" ? 3 : role === "TESTER" ? 2 : 1;
}
