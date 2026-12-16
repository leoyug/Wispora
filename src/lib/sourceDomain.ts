export function sourceDomain(url: string, fallback: string) {
  try {
    const { hostname } = new URL(url);
    return hostname.replace(/^www\./i, "") || fallback;
  } catch {
    return fallback;
  }
}
