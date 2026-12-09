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

describe('ViagensComponent busca e filtros da listagem', () => {
  const card = (title: string, menuId: string, scope: 'nacional' | 'internacional', continent: string, location: string) => ({
    slug: title, path: `/${title}/`, title, location, date: '', duration: '', image: '', price: '', spots: '',
    showSpots: false, guide: '', coordinator: '', category: '', menuIds: [menuId], scope, continent
  });
  let component: ViagensComponent;

  beforeEach(() => {
    component = new ViagensComponent({} as never, {} as never, {} as never, {} as never,
      {} as never, {} as never, {} as never, {} as never);
    component.viagens = [
      card('Lençóis Maranhenses', 'curadoria', 'nacional', 'brasil', 'Brasil'),
      card('Suíça e os Alpes', 'curadoria', 'internacional', 'europa', 'Suíça'),
      card('Japão nas Cerejeiras', 'curadoria', 'internacional', 'asia', 'Japão'),
      card('Itália: Rota de Fé', 'regulares', 'internacional', 'europa', 'Itália'),
      card('Férias em Aparecida', 'peregrinacao', 'nacional', 'brasil', 'Brasil')
    ] as never;
  });

  const titles = () => component.filtered.map(v => v.title);

  it('a busca procura só dentro do menu aberto', () => {
    component.selectedMenuId = 'curadoria';
    component.onSearchInput('suica');
    expect(titles()).toEqual(['Suíça e os Alpes']);

    component.onSearchInput('italia');
    expect(titles()).toEqual([]);
  });

  it('em "Todas", a busca procura entre todas as viagens', () => {
    component.onSearchInput('ITÁLIA');
    expect(titles()).toEqual(['Itália: Rota de Fé']);
  });

  it('mostra Brasil/Internacional só no menu que tem os dois', () => {
    component.selectedMenuId = 'curadoria';
    expect(component.showScopeFilter).toBe(true);

    component.selectScope('nacional');
    expect(titles()).toEqual(['Lençóis Maranhenses']);
    component.selectScope('internacional');
    expect(titles()).toEqual(['Suíça e os Alpes', 'Japão nas Cerejeiras']);

    component.selectedMenuId = 'regulares';
    expect(component.showScopeFilter).toBe(false);
    expect(titles()).toEqual(['Itália: Rota de Fé']);
  });

  it('filtra pelo continente vindo de "Unitur pelo Mundo"', () => {
    (component as unknown as { filterContinent: string }).filterContinent = 'europa';
    expect(titles()).toEqual(['Suíça e os Alpes', 'Itália: Rota de Fé']);
    expect(component.hasActiveSearch).toBe(true);
  });
});
