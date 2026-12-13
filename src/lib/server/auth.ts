import crypto from "crypto";
import { NextRequest } from "next/server";
import { StaffRole } from "@/lib/types";
import { getSupabaseAdmin } from "./supabase";

export interface StaffJwtPayload {
  sub: string;
  role: StaffRole;
  type: "staff";
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  return Buffer.from(
    input.replace(/-/g, "+").replace(/_/g, "/") + pad,
    "base64"
  );
}

function signJwt(
  payload: Omit<StaffJwtPayload, "exp">,
  secret: string,
  expiresInSeconds: number
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
    })
  );
  const sig = base64UrlEncode(
    crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

export function verifyJwt(token: string, secret: string): StaffJwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest()
    );
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(
      base64UrlDecode(body).toString("utf8")
    ) as StaffJwtPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getAccessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing or weak JWT_ACCESS_SECRET in production");
    }
    return "local-dev-only-crm-access-secret-key";
  }
  return secret;
}

export function getRefreshSecret(): string {
  const secret = process.env.JWT_REFRESH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing or weak JWT_REFRESH_SECRET in production");
    }
    return "local-dev-only-crm-refresh-secret-key";
  }
  return secret;
}

export function issueStaffTokens(userId: string, role: StaffRole) {
  const base = { sub: userId, role, type: "staff" as const };
  return {
    accessToken: signJwt(base, getAccessSecret(), 60 * 60),
    refreshToken: signJwt(base, getRefreshSecret(), 60 * 60 * 24 * 30),
  };
}

export function getAuthStaff(req: NextRequest): StaffJwtPayload | null {
  const header = req.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) return null;
  const payload = verifyJwt(header.slice(7).trim(), getAccessSecret());
  if (!payload || payload.type !== "staff") return null;
  return payload;
}

export async function requireActiveStaff(
  req: NextRequest
): Promise<(StaffJwtPayload & { name: string }) | null> {
  const payload = getAuthStaff(req);
  if (!payload) return null;
  const sb = getSupabaseAdmin();
  const { data: user } = await sb
    .from("User")
    .select("id, name, role, isActive")
    .eq("id", payload.sub)
    .maybeSingle();

  if (!user || !user.isActive) return null;
  return {
    ...payload,
    role: user.role as StaffRole,
    name: String(user.name ?? "Staff"),
  };
}
