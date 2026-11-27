import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, Subscription } from 'rxjs';
import { Trip } from '../../core/models/trip.model';
import { TripTag } from '../../core/models/tag.model';
import { TripService } from '../../core/services/trip.service';
import { TagService } from '../../core/services/tag.service';
import { TagBadge, resolveTagBadge } from '../../core/utils/tag-badge';
import { ResolvedTripPrice, formatTripBRL, formatTripForeign } from '../../core/utils/trip-pricing';
import { ExchangeRateService } from '../../core/services/exchange-rate.service';
import { SiteContentService } from '../../core/services/site-content.service';
import { SeoService } from '../../core/services/seo.service';
import { slugFromHeaderRoute } from '../../core/models/site-content.model';
import { resolveTripMenuIds, tripMenuLabel } from '../../core/utils/trip-menu';
import { tripLinkPath } from '../../core/utils/trip-scope';

interface ViagemCard {
  slug: string;
  /** Endereço canônico da viagem, usado no link do card. */
  path: string;
  title: string;
  location: string;
  date: string;
  duration: string;
  image: string;
  imagePosition?: string;
  imageFit?: string;
  imageRotation?: number;
  price: string;
  spots: string;
  showSpots: boolean;
  foreignPrice?: string;
  guide: string;
  coordinator: string;
  category: string;
  tagId?: number | null;
  menuIds: string[];
  startDate?: Date;
}

interface CategoryFilter {
  /** '' representa "Todas". */
  id: string;
  label: string;
}

@Component({
  selector: 'app-viagens',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './viagens.component.html',
  styleUrl: './viagens.component.scss'
})
export class ViagensComponent implements OnInit, OnDestroy {
  private readonly fallbackImage = 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=500&h=350&fit=crop';
  loading = false;
  error = '';

  viagens: ViagemCard[] = [];
  /** Tags cadastradas, para resolver o badge de cada card por `tagId`. */
  tags: TripTag[] = [];

  /** id do menu selecionado; '' = Todas. */
  selectedMenuId = '';
  /** Label exibido no hero/SEO. */
  selectedCategory = 'Todas';
  /** Filtros (chips) montados a partir dos menus reais do header. */
  categories: CategoryFilter[] = [{ id: '', label: 'Todas' }];

  /** Paginação: 15 viagens por página. */
  readonly pageSize = 15;
  currentPage = 1;
  private routeSub?: Subscription;
  private querySub?: Subscription;
  private filterDestination = '';
  private filterStartDate: Date | null = null;
  private filterEndDate: Date | null = null;

  /** Texto original digitado na busca (para o informativo de "filtrando por..."). */
  searchTermLabel = '';
  /** Datas de filtro formatadas para exibição (vazio se não houver). */
  searchStartLabel = '';
  searchEndLabel = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private tripService: TripService,
    private exchangeRateService: ExchangeRateService,
    private siteContentService: SiteContentService,
    private cdr: ChangeDetectorRef,
    private seo: SeoService,
    private tagService: TagService
  ) {}

  /** Badge da tag da viagem, ou null se ela não tem tag / a tag foi excluída. */
  tagBadge(tagId: number | null | undefined): TagBadge | null {
    return resolveTagBadge(tagId, this.tags);
  }

  ngOnInit() {
    // Tags dos cards (chegam independentemente das viagens). markForCheck e não
    // detectChanges: o cache do TagService reemite de forma síncrona quando já
    // está quente, e forçar CD aqui dentro do ngOnInit seria reentrante.
    this.tagService.getAllTags().subscribe(tags => {
      this.tags = tags;
      this.cdr.markForCheck();
    });

    // Monta os filtros com o que já está em cache (imediato)...
    this.rebuildCategories();
    this.updateSelectedCategory();

    // ...e atualiza quando o header chegar do Firestore (slug → menu).
    this.siteContentService.loadHeader().subscribe(() => {
      this.rebuildCategories();
      this.updateSelectedCategory();
      this.refreshCategoryLabels();
      this.cdr.detectChanges();
    });

    this.routeSub = this.route.url.subscribe(() => {
      this.updateSelectedCategory();
      this.cdr.detectChanges();
    });
    this.querySub = this.route.queryParamMap.subscribe(params => {
      const rawTerm = (params.get('destination') || '').trim();
      this.filterDestination = this.normalizeText(rawTerm);
      this.searchTermLabel = rawTerm;
      this.filterStartDate = this.parseFilterDate(params.get('startDate'));
      this.filterEndDate = this.parseFilterDate(params.get('endDate'));
      this.searchStartLabel = this.formatFilterDateLabel(this.filterStartDate);
      this.searchEndLabel = this.formatFilterDateLabel(this.filterEndDate);
      // Mudou o filtro de busca → volta para a primeira página.
      this.currentPage = 1;
      this.cdr.detectChanges();
    });
    this.updateSelectedCategory();
    this.loadTrips();
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.querySub?.unsubscribe();
  }

  /** Reconstrói os chips de filtro a partir dos menus reais do header. */
  private rebuildCategories() {
    const menus = this.siteContentService.getCurrentHeaderLinks()
      .filter(link => link.visible)
      .map(link => ({ id: link.id, label: link.label }));
    this.categories = [{ id: '', label: 'Todas' }, ...menus];
  }

  /**
   * Resolve o menu selecionado a partir do slug da URL.
   * Casa pelo ID estável do menu (via slug da rota), não por label — assim
   * renomear o menu nunca quebra a listagem.
   */
  private updateSelectedCategory() {
    const path = this.route.snapshot.url.map(s => s.path).join('/');
    const lastSegment = this.route.snapshot.url[this.route.snapshot.url.length - 1]?.path || '';
    const previousMenuId = this.selectedMenuId;

    if (!path || path === 'viagens') {
      this.selectedMenuId = '';
      this.selectedCategory = 'Todas';
      if (this.selectedMenuId !== previousMenuId) {
        this.currentPage = 1;
      }
      this.applySeo();
      return;
    }

    const links = this.siteContentService.getCurrentHeaderLinks();
    const link = links.find(l => slugFromHeaderRoute(l.route) === lastSegment);

    this.selectedMenuId = link?.id || '';
    this.selectedCategory = link?.label || 'Todas';
    if (this.selectedMenuId !== previousMenuId) {
      this.currentPage = 1;
    }
    this.applySeo();
  }

  /** Meta tags da listagem; varia título/canonical conforme a categoria. */
  private applySeo() {
    const path = '/' + this.route.snapshot.url.map(s => s.path).join('/');
    const canonicalPath = (path === '/' ? '/viagens' : path) + '/';

    const isAll = this.selectedCategory === 'Todas';
    const title = isAll
      ? 'Viagens e Roteiros | Unitur Agência de Viagens'
      : `${this.selectedCategory} | Unitur`;
    const description = isAll
      ? 'Confira todas as viagens e roteiros da Unitur: peregrinações, viagens regulares e curadoria pelo Brasil e pelo mundo.'
      : `Conheça as opções de ${this.selectedCategory.toLowerCase()} organizadas pela Unitur, com acompanhamento em todas as etapas.`;

    this.seo.setMeta({ title, description, canonicalPath, type: 'website' });
  }

  get filtered() {
    const term = this.filterDestination;
    const startDate = this.filterStartDate;
    const endDate = this.filterEndDate;
    const hasSearch = !!term || !!startDate || !!endDate;

    // Quebra o termo em palavras: cada palavra precisa casar em ALGUM campo
    // (busca tipo "like"). Ex.: "padre brasil" acha viagem cujo guia tem "padre"
    // E o país tem "brasil". Acentos são ignorados (normalizeText).
    const words = term ? term.split(/\s+/).filter(Boolean) : [];

    return this.viagens.filter(v => {
      const matchesCategory = hasSearch || !this.selectedMenuId || v.menuIds.includes(this.selectedMenuId);

      // Texto pesquisável agregado de todos os campos relevantes da viagem.
      const haystack = this.normalizeText([
        v.title,
        v.location,
        v.category,
        v.guide,
        v.coordinator,
        v.date,
        v.duration
      ].join(' '));

      const matchesText = !words.length || words.every(word => haystack.includes(word));

      const tripDate = this.parseFilterDate(v.startDate);
      const matchesStart = !startDate || (tripDate ? tripDate >= startDate : false);
      const matchesEnd = !endDate || (tripDate ? tripDate <= endDate : false);

      return matchesCategory && matchesText && matchesStart && matchesEnd;
    });
  }

  /** Total de páginas da listagem filtrada (mínimo 1). */
  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filtered.length / this.pageSize));
  }

  /** Fatia da página atual (15 itens). Clampa a página se a lista encolheu. */
  get pagedViagens(): ViagemCard[] {
    const page = Math.min(this.currentPage, this.totalPages);
    const start = (page - 1) * this.pageSize;
    return this.filtered.slice(start, start + this.pageSize);
  }

  /** Lista de números de página para os controles ([1, 2, 3, ...]). */
  get pageList(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  goToPage(page: number) {
    const clamped = Math.min(Math.max(1, page), this.totalPages);
    if (clamped === this.currentPage) {
      return;
    }
    this.currentPage = clamped;
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /** minúsculas + sem acentos, para a busca casar "sao paulo" com "São Paulo". */
  private normalizeText(value?: string | null): string {
    return (value || '')
      .toString()
      .toLowerCase()
      .normalize('NFD')
      // Remove os diacríticos (acentos) decompostos pelo NFD (U+0300–U+036F).
      .replace(/[̀-ͯ]/g, '')
      .trim();
  }

  /**
   * Título exibido no banner. Quando nenhuma categoria está selecionada,
   * `selectedCategory` é 'Todas' (usado internamente para filtro/SEO), mas no
   * banner mostramos algo mais convidativo em vez da palavra "Todas".
   */
  get heroTitle(): string {
    return this.selectedCategory === 'Todas' ? 'Encontre sua Viagem' : this.selectedCategory;
  }

  /** Há algum filtro de busca (termo ou datas) vindo da URL? */
  get hasActiveSearch(): boolean {
    return !!this.filterDestination || !!this.filterStartDate || !!this.filterEndDate;
  }

  /**
   * Remove os filtros de busca: limpa os query params da URL, o que faz a
   * listagem voltar a mostrar todas as viagens (a categoria selecionada volta
   * a valer normalmente).
   */
  clearSearch() {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { destination: null, startDate: null, endDate: null },
      queryParamsHandling: 'merge'
    });
  }

  private formatFilterDateLabel(date: Date | null): string {
    if (!date) {
      return '';
    }
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /**
   * Abre a listagem do menu no endereço dele (/viagens/<slug>/; "Todas" é
   * /viagens/). Antes o filtro só trocava a lista na tela e a URL, o título,
   * o canonical e o menu ativo do cabeçalho continuavam os da categoria
   * anterior. A seleção em si é feita por updateSelectedCategory(), a partir
   * da URL. Sem rolar para o topo: o visitante continua nos filtros.
   */
  selectCategory(cat: CategoryFilter) {
    const route = cat.id ? this.categoryRoute(cat.id) : '/viagens';
    if (!route) return;
    void this.router.navigateByUrl(route, { scroll: 'manual' });
  }

  /** Rota do menu ("/viagens/<slug>"), ou '' se o menu não existe mais. */
  private categoryRoute(menuId: string): string {
    const link = this.siteContentService.getCurrentHeaderLinks().find(l => l.id === menuId);
    const slug = link ? slugFromHeaderRoute(link.route) : '';
    return slug ? `/viagens/${slug}` : '';
  }

  useFallbackImage(event: Event) {
    const image = event.target as HTMLImageElement;
    image.onerror = null;
    image.src = this.fallbackImage;
  }

  private loadTrips() {
    this.loading = true;
    this.error = '';

    this.tripService.getTrips({ status: 'active', limit: 100, light: true }).pipe(
      catchError((err) => {
        console.error('Erro ao carregar viagens publicas', err);
        this.error = 'Não foi possível carregar as viagens cadastradas.';
        return of({ data: [], total: 0, page: 1, limit: 100, totalPages: 1, hasNextPage: false });
      }),
      finalize(() => {
        this.loading = false;
        this.cdr.detectChanges();
      })
    ).subscribe(response => {
      this.viagens = response.data.map(trip => this.mapTrip(trip));
      this.cdr.detectChanges();
    });
  }

  /**
   * Se as viagens chegaram antes do cabeçalho, o selo foi montado com os nomes
   * em cache/padrão; reaplica com os nomes atuais dos menus.
   */
  private refreshCategoryLabels() {
    const links = this.siteContentService.getCurrentHeaderLinks();
    this.viagens = this.viagens.map(card => ({
      ...card,
      category: tripMenuLabel({ menuIds: card.menuIds }, links)
    }));
  }

  private mapTrip(trip: Trip): ViagemCard {
    const slug = trip.slug || this.tripService.generateSlug(trip.title) || String(trip.id);
    const card: ViagemCard = {
      slug,
      path: tripLinkPath(trip, slug),
      title: trip.title,
      location: trip.country || trip.destination || 'A definir',
      date: trip.period || this.formatPeriod(trip.startDate),
      duration: trip.duration ? `${trip.duration} dias` : 'A definir',
      image: this.normalizeImage(trip.mainImage),
      imagePosition: trip.mainImagePosition || '50% 50%',
      imageFit: trip.mainImageFit || 'cover',
      imageRotation: Number(trip.mainImageRotation || 0),
      price: 'Consulte',
      foreignPrice: '',
      spots: `${Number(trip.availableSpots || 0)} vagas`,
      showSpots: trip.showAvailableSpots !== false,
      guide: (trip.spiritualGuide || '').trim(),
      coordinator: (trip.coordinator || '').trim(),
      tagId: trip.tagId ?? null,
      menuIds: resolveTripMenuIds(trip),
      category: tripMenuLabel(trip, this.siteContentService.getCurrentHeaderLinks()),
      startDate: trip.startDate
    };
    this.attachPrices(card, trip);
    return card;
  }

  /**
   * Preenche R$ e valor em moeda estrangeira a partir do que está cadastrado na
   * viagem (ver `computeTripPrice`). Pinta na hora com as cotações em cache e
   * corrige quando as do Firestore chegam.
   */
  private attachPrices(card: ViagemCard, trip: Trip) {
    const apply = (resolved: ResolvedTripPrice) => {
      card.price = formatTripBRL(resolved.brl);
      card.foreignPrice = formatTripForeign(resolved);
    };

    apply(this.exchangeRateService.resolveTripPriceSnapshot(trip));
    this.exchangeRateService.resolveTripPrice(trip).subscribe(resolved => {
      apply(resolved);
      this.cdr.markForCheck();
    });
  }

  private normalizeImage(value?: string): string {
    const image = String(value || '').trim();
    return image || this.fallbackImage;
  }

  private parseFilterDate(value?: Date | string | null): Date | null {
    if (!value) {
      return null;
    }

    const parsed = value instanceof Date ? value : new Date(`${value}`.includes('T') ? value : `${value}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    parsed.setHours(0, 0, 0, 0);
    return parsed;
  }

  private formatPeriod(date?: Date) {
    if (!date) {
      return 'A definir';
    }

    const parsedDate = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      return 'A definir';
    }

    return parsedDate.toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric'
    });
  }
}

