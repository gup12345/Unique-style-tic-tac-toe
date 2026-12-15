import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const SESSION_COOKIE = "dune_duel_session";
const SESSION_TTL_SESSIONS = 60 * 60 *24 * 30;
const globalForSession = globalThis as typeof globalThis & { __duneDuelSessionSecret?: string };
const SESSION_SECRET =       
  process.env.SESSION_SECRET ??
  process.env.AUTH_SECRET ??
  globalForSession.__duneDuelSessionSecret ??
  randomBytes(32).toString("hex")

if (!process.env.SESSION_SECRET && !process.env.AUTH_SECRET) {
  globalForSession.__duneDuelSessionSecret = SESSION_SECRET;
}

function sign(payload: string) {
  return createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
}

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey as Buffer);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `${salt.toString("hex")}.${key.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  const [saltHex, keyHex] = storedHash.split(".");
  if (!saltHex || !keyHex) return false;

  try {
    const expected = Buffer.from(keyHex, "hex");
    const actual = await deriveKey(password, Buffer.from(saltHex, "hex"));
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export async function setSession(userId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${userId}.${expiresAt}`;
  const jar = await cookies();

  jar.set(SESSION_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUserId() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [userId, expiresAtText, providedSignature] = parts;
  const payload = `${userId}.${expiresAtText}`;
  const expectedSignature = Buffer.from(sign(payload), "hex");
  const actualSignature = Buffer.from(providedSignature, "hex");

  if (
    !/^[0-9a-f-]{36}$/i.test(userId) ||
    !/^\d{10}$/.test(expiresAtText) ||
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature) ||
    Number(expiresAtText) <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  return userId;
}
