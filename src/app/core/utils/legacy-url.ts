/**
 * Primeiros trechos de endereço que são rotas do site atual: um caminho
 * desconhecido abaixo deles não é post antigo do WordPress.
 */
const SITE_PREFIXES = new Set([
  'about', 'admin', 'administrador', 'api', 'categoria-internacional', 'categoria-nacional',
  'contato', 'roteiros-internacionais', 'roteiros-nacionais', 'sobre', 'viagens'
]);

/** Trechos de /blog/ que não são post (listagens). */
const BLOG_SECTIONS = new Set(['categoria', 'page']);

const SLUG = /^[a-z0-9][a-z0-9_-]*$/;

/**
 * Endereços do WordPress antigo que levam a um post do blog atual.
 *
 * No WordPress os posts ficaram na raiz do site (/<post>/) antes de irem para
 * /blog/<post>/, e cada foto tinha uma "página de anexo" (/<post>/<foto>/,
 * /<post>/attachment/<foto>/ ou /blog/<post>/attachment/<foto>/). O WordPress
 * redirecionava esses endereços sozinho; o site novo não, e eles continuam no
 * Google, em favoritos e dentro do texto dos posts importados — e caíam em
 * "Página não encontrada".
 *
 * Devolve o slug do post que o endereço indica, ou null quando o formato não é
 * de post antigo. Quem chama confirma que o post existe antes de redirecionar.
 */
export function legacyPostSlug(url: string): string | null {
  const path = String(url || '').split(/[?#]/)[0];
  const segments = path.split('/').filter(Boolean).map(decodeSegment).map(segment => segment.toLowerCase());

  if (segments[0] === 'blog') {
    // /blog/<post>/<foto>/ ou /blog/<post>/attachment/<foto>/
    if (segments.length === 3 || (segments.length === 4 && segments[2] === 'attachment')) {
      return BLOG_SECTIONS.has(segments[1]) ? null : slugOrNull(segments[1]);
    }
    return null;
  }

  // /<post>/, /<post>/<foto>/ ou /<post>/attachment/<foto>/
  if (segments.length === 0 || segments.length > 3) return null;
  if (segments.length === 3 && segments[1] !== 'attachment') return null;
  if (SITE_PREFIXES.has(segments[0])) return null;
  return slugOrNull(segments[0]);
}

function slugOrNull(value: string): string | null {
  return SLUG.test(value) ? value : null;
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
