import { describe, expect, it } from 'vitest';
import { normalizeBannerLink, resolveBannerLink } from './banner-link';

describe('normalizeBannerLink', () => {
  it('mantém caminhos do site', () => {
    expect(normalizeBannerLink('/viagens/viagens-culturais/')).toBe('/viagens/viagens-culturais/');
    expect(normalizeBannerLink('  viagens/viagens-culturais ')).toBe('/viagens/viagens-culturais');
  });

  it('transforma o endereço completo do próprio site em caminho', () => {
    expect(normalizeBannerLink('https://www.unitur.com.br/viagens/peregrinacoes-nacionais/'))
      .toBe('/viagens/peregrinacoes-nacionais/');
    expect(normalizeBannerLink('https://unitur.com.br/viagens/?destination=italia')).toBe('/viagens/?destination=italia');
    expect(normalizeBannerLink('www.unitur.com.br')).toBe('/');
  });

  it('aceita sites externos, completando o https', () => {
    expect(normalizeBannerLink('https://www.kangaroo.com.br/pacotes/japao/x.html'))
      .toBe('https://www.kangaroo.com.br/pacotes/japao/x.html');
    expect(normalizeBannerLink('fornecedor.com.br/pacote')).toBe('https://fornecedor.com.br/pacote');
  });

  it('recusa esquemas perigosos', () => {
    expect(normalizeBannerLink('javascript:alert(1)')).toBe('');
    expect(normalizeBannerLink('data:text/html,oi')).toBe('');
  });

  it('vazio continua vazio', () => {
    expect(normalizeBannerLink('')).toBe('');
    expect(resolveBannerLink(undefined)).toBeNull();
  });
});

describe('resolveBannerLink', () => {
  it('marca links de outros sites como externos', () => {
    expect(resolveBannerLink('https://wa.me/555132723377')).toEqual({ href: 'https://wa.me/555132723377', external: true });
    expect(resolveBannerLink('https://www.unitur.com.br/blog/')).toEqual({ href: '/blog/', external: false });
  });
});
