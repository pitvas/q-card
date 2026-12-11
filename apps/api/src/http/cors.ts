/**
 * Разрешён сам origin фронта и его поддомены первого уровня:
 * Cloudflare Pages отдаёт превью как `<hash>.<project>.pages.dev` и `<branch>.<project>.pages.dev`.
 */
export function isAllowedOrigin(origin: string, webOrigin: string): boolean {
  let candidate: URL;
  try {
    candidate = new URL(origin);
  } catch {
    return false;
  }
  const allowed = new URL(webOrigin);
  if (candidate.protocol !== allowed.protocol || candidate.port !== allowed.port) {
    return false;
  }
  const host = candidate.hostname;
  if (host === allowed.hostname) return true;
  const suffix = `.${allowed.hostname}`;
  return host.endsWith(suffix) && !host.slice(0, -suffix.length).includes('.');
}
