import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ViagensComponent } from './viagens.component';
import { HeaderLink } from '../../core/models/site-content.model';

describe('ViagensComponent filtros por menu', () => {
  const links: HeaderLink[] = [
    { id: 'peregrinacao', label: 'Peregrinações Nacionais', route: '/viagens/peregrinacoes-nacionais', order: 0, visible: true },
    { id: 'regulares', label: 'Peregrinações Internacionais', route: '/viagens/peregrinacoes-internacionais', order: 1, visible: true },
    { id: 'curadoria', label: 'Viagens Culturais', route: '/viagens/viagens-culturais', order: 2, visible: true }
  ];
  const router = { navigateByUrl: vi.fn() };
  const siteContent = { getCurrentHeaderLinks: () => links };
  let component: ViagensComponent;

  beforeEach(() => {
    vi.clearAllMocks();
    router.navigateByUrl.mockResolvedValue(true);
    component = new ViagensComponent({} as never, router as never, {} as never, {} as never,
      siteContent as never, {} as never, {} as never, {} as never);
  });

  it('leva o filtro para o endereço do menu, sem rolar para o topo', () => {
    component.selectCategory({ id: 'regulares', label: 'Peregrinações Internacionais' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/viagens/peregrinacoes-internacionais', { scroll: 'manual' });

    component.selectCategory({ id: 'curadoria', label: 'Viagens Culturais' });
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/viagens/viagens-culturais', { scroll: 'manual' });
  });

  it('"Todas" volta para /viagens', () => {
    component.selectCategory({ id: '', label: 'Todas' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/viagens', { scroll: 'manual' });
  });

  it('ignora um menu que não existe mais', () => {
    component.selectCategory({ id: 'removido', label: 'Menu removido' });
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
