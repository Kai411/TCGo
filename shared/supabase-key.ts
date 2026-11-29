// Headers for a server-side call to Supabase's REST API.
//
// Legacy keys (service_role, anon) are JWTs and go on both apikey and
// Authorization: Bearer. The newer secret keys (sb_secret_…) aren't JWTs, and
// Supabase says to send them on apikey only: a Bearer header that isn't a JWT
// can be rejected as "Invalid JWT". Legacy keys retire in early 2027.
export const supabaseKeyHeaders = (key: string): Record<string, string> =>
  key.startsWith("eyJ") ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
