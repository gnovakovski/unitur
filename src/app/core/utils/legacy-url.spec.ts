import { describe, expect, it } from 'vitest';
import { legacyPostSlug } from './legacy-url';

describe('legacyPostSlug', () => {
  it('post antigo na raiz do site', () => {
    expect(legacyPostSlug('/um-roteiro-de-tres-dias-por-roma/')).toBe('um-roteiro-de-tres-dias-por-roma');
    expect(legacyPostSlug('/Um-Roteiro-De-Tres-Dias-Por-Roma')).toBe('um-roteiro-de-tres-dias-por-roma');
  });

  it('página de anexo (foto) de um post', () => {
    expect(legacyPostSlug('/assis-cultura-transbordante-e-dupla-santidade/assisi-2284941_1280/')).toBe('assis-cultura-transbordante-e-dupla-santidade');
    expect(legacyPostSlug('/10-filmes-que-dao-vontade-de-fazer-as-malas-e-viajar/despertar-paix%C3%A3o/')).toBe('10-filmes-que-dao-vontade-de-fazer-as-malas-e-viajar');
    expect(legacyPostSlug('/post-x/attachment/foto-1/')).toBe('post-x');
    expect(legacyPostSlug('/blog/unitur-celebra-30-anos-com-noite-de-gala/attachment/ap2025_003/')).toBe('unitur-celebra-30-anos-com-noite-de-gala');
    expect(legacyPostSlug('/blog/post-x/foto-1/?utm_source=x')).toBe('post-x');
  });

  it('ignora rotas do site, listagens do blog e formatos que não são de post', () => {
    expect(legacyPostSlug('/')).toBeNull();
    expect(legacyPostSlug('/viagens/x/y/')).toBeNull();
    expect(legacyPostSlug('/roteiros-internacionais/x/attachment/y/')).toBeNull();
    expect(legacyPostSlug('/blog/categoria/blog/turismo-religioso/page/2/')).toBeNull();
    expect(legacyPostSlug('/blog/page/2/x/')).toBeNull();
    expect(legacyPostSlug('/blog/post-x/')).toBeNull();
    expect(legacyPostSlug('/a/b/c/')).toBeNull();
    expect(legacyPostSlug('/a/b/c/d/')).toBeNull();
    expect(legacyPostSlug('/pacotes-internacionais/detalhes-do-pacote-de-porto%20alegre/1/2/')).toBeNull();
    expect(legacyPostSlug('/.env')).toBeNull();
  });
});
