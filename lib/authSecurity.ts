import type { NextRequest } from "next/server";

interface Bucket {
  count: number;
  resetAt: number;
}

const AUTH_BUCKETS = new Map<string, Bucket>();

export function extractClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}

/**
 * In-memory per-bucket rate limiter protecting login, signup, claims, and emergency alerts.
 */
export function checkActionRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const existing = AUTH_BUCKETS.get(bucketKey);
  if (!existing || now > existing.resetAt) {
    AUTH_BUCKETS.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}

export function validateEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Enforces strong password policy: >=8 chars, uppercase, lowercase, and numeric digit.
 */
export function validateStrongPassword(password: string): {
  ok: boolean;
  reason?: string;
} {
  if (password.length < 8) {
    return {
      ok: false,
      reason: "Password must be at least 8 characters long.",
    };
  }
  if (!/[A-Z]/.test(password)) {
    return {
      ok: false,
      reason: "Password must include at least one uppercase letter.",
    };
  }
  if (!/[a-z]/.test(password)) {
    return {
      ok: false,
      reason: "Password must include at least one lowercase letter.",
    };
  }
  if (!/\d/.test(password)) {
    return {
      ok: false,
      reason: "Password must include at least one number.",
    };
  }
  return { ok: true };
}

/** "+91 98765 43210", "098765-43210" → "9876543210". null when it isn't an Indian mobile number. */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "").replace(/^(?:0091|91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}
