// Server-side identity for routes that move money or mutate other people's
// documents. The client sends its Firebase ID token as `Authorization: Bearer
// <token>`; we verify it with the Admin SDK.
//
// Use `useAuthedFetch()` on the client — it attaches the header for you.

import type { H3Event } from "h3";
import { getAdminAuth } from "~/server/utils/firebase-admin";
import { isAdminUid } from "~/shared/admins";

export interface AuthedUser {
  uid: string;
  email?: string;
  name?: string;
}

export const requireUser = async (event: H3Event): Promise<AuthedUser> => {
  const header = getHeader(event, "authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    throw createError({ statusCode: 401, message: "Sign in required" });
  }
  // A missing or broken service account is a server problem, not the user's
  // session: report it as 503 and log why, instead of telling a signed-in
  // user their session expired.
  let adminAuth: ReturnType<typeof getAdminAuth>;
  try {
    adminAuth = getAdminAuth();
  } catch (err) {
    console.error("[auth] Firebase Admin init failed:", (err as Error)?.message || err);
    throw createError({
      statusCode: 503,
      message: "Sign-in check is unavailable on the server right now",
    });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return { uid: decoded.uid, email: decoded.email, name: decoded.name };
  } catch (err) {
    const code = (err as { code?: string })?.code || "";
    console.warn("[auth] verifyIdToken failed:", code || (err as Error)?.message || err);
    throw createError({ statusCode: 401, message: "Invalid or expired session" });
  }
};

export const requireAdmin = async (event: H3Event): Promise<AuthedUser> => {
  const user = await requireUser(event);
  if (!isAdminUid(user.uid)) {
    throw createError({ statusCode: 403, message: "Admin only" });
  }
  return user;
};
