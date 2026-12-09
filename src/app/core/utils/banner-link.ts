/** Endereços do próprio site: um link para eles navega sem recarregar a página. */
const SITE_HOSTS = new Set(['unitur.com.br', 'www.unitur.com.br']);

/** Destino do clique em um banner da home. */
export interface BannerLinkTarget {
  /** Caminho do site ("/viagens/viagens-culturais/") ou URL externa completa. */
  href: string;
  /** Site externo: abre em nova aba. */
  external: boolean;
}

/**
 * Normaliza o link digitado no cadastro do banner. Devolve '' para vazio ou
 * para um endereço que não pode ser usado (ex.: `javascript:`).
 *
 *  - "/viagens/viagens-culturais/" ou "viagens/viagens-culturais" → caminho do site;
 *  - "https://www.unitur.com.br/blog/x/" → "/blog/x/" (mesmo site);
 *  - "www.fornecedor.com.br/pacote" → "https://www.fornecedor.com.br/pacote";
 *  - "https://fornecedor.com/x" → como está.
 */
export function normalizeBannerLink(raw: string | null | undefined): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (/^\/(?!\/)/.test(value)) return value;

  let candidate = value;
  if (value.startsWith('//')) {
    candidate = `https:${value}`;
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    // Sem esquema: domínio ("www.site.com/x") ou caminho sem a barra inicial.
    if (!/^[^/\s?#]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(value)) return `/${value}`;
    candidate = `https://${value}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return '';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  if (SITE_HOSTS.has(url.hostname.toLowerCase())) {
    return `${url.pathname}${url.search}${url.hash}` || '/';
  }
  return url.href;
}

/** Destino do banner, ou null quando não há link utilizável. */
export function resolveBannerLink(raw: string | null | undefined): BannerLinkTarget | null {
  const href = normalizeBannerLink(raw);
  return href ? { href, external: !href.startsWith('/') } : null;
}
