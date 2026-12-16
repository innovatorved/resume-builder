/**
 * Compute SHA-256 hex digest of a LaTeX source string using Web Crypto
 * (works in Cloudflare Workers, Node.js, Bun, and browsers).
 */
export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
