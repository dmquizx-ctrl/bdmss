const syntheticEmailDomain = "bdmss.local";

export function usernameToSyntheticEmail(username: string): string {
  const normalized = username
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9._-]/g, "");

  return normalized ? `${normalized}@${syntheticEmailDomain}` : "";
}