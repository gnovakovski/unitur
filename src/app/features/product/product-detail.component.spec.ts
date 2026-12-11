import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductDetailComponent } from './product-detail.component';
import { TripService } from '../../core/services/trip.service';
import { ExchangeRateService } from '../../core/services/exchange-rate.service';
import { SeoService } from '../../core/services/seo.service';
import { SiteContentService } from '../../core/services/site-content.service';
import { TagService } from '../../core/services/tag.service';

describe('ProductDetailComponent download somente do roteiro anexado', () => {
  beforeEach(() => {
    vi.spyOn(ProductDetailComponent.prototype, 'ngOnInit').mockImplementation(() => {});
    TestBed.configureTestingModule({ imports: [ProductDetailComponent], providers: [provideRouter([]),
      ...[TripService, ExchangeRateService, SeoService, SiteContentService, TagService].map(provide => ({ provide, useValue: {} }))
    ] });
  });
  afterEach(() => vi.restoreAllMocks());

  function render(url: string, extra: Partial<NonNullable<ProductDetailComponent['trip']>> = {}) {
    const fixture = TestBed.createComponent(ProductDetailComponent);
    fixture.componentInstance.trip = {
      slug: 'viagem', title: 'Viagem teste', menuIds: [], destination: 'Brasil', date: '22/11/2026', duration: '1 dia',
      price: 'R$ 150,00', spots: '', showSpots: false, guide: '', coordinator: '', image: '/foto.jpg', summary: 'Descrição',
      highlights: [], itinerary: [], included: [], notIncluded: [], itineraryPdfUrl: url, itineraryPdfName: 'roteiro-original.pdf',
      hasDepartures: false, departures: [], departureCurrency: 'BRL', departureNotes: [], accommodations: [], mealPlan: '',
      ...extra
    };
    fixture.detectChanges();
    return { page: fixture.nativeElement as HTMLElement, component: fixture.componentInstance };
  }

  const downloadButton = (page: HTMLElement) =>
    Array.from(page.querySelectorAll('.trip-actions button')).find(button => button.textContent?.includes('Baixar roteiro'));

  it('disponibiliza exatamente o arquivo anexado pela equipe', () => {
    const { page } = render('https://storage.example/roteiro-original.pdf');
    const link = page.querySelector('.trip-actions a') as HTMLAnchorElement;
    expect(link.textContent).toContain('Baixar roteiro');
    expect(link.href).toBe('https://storage.example/roteiro-original.pdf');
    expect(link.download).toBe('roteiro-original.pdf');
    expect(downloadButton(page)).toBeUndefined();
  });

  it('sem PDF cadastrado, oculta o download e mantém o compartilhamento', () => {
    const { page } = render('');
    expect(page.querySelector('.trip-actions a')).toBeNull();
    expect(page.textContent).toContain('Compartilhar roteiro');

    expect(downloadButton(page)).toBeUndefined();
    expect(page.textContent).not.toContain('Baixar roteiro');
  });
});

describe('ProductDetailComponent saídas regulares', () => {
  beforeEach(() => {
    vi.spyOn(ProductDetailComponent.prototype, 'ngOnInit').mockImplementation(() => {});
    TestBed.configureTestingModule({ imports: [ProductDetailComponent], providers: [provideRouter([]),
      ...[TripService, ExchangeRateService, SeoService, SiteContentService, TagService].map(provide => ({ provide, useValue: {} }))
    ] });
  });
  afterEach(() => vi.restoreAllMocks());

  function render(extra: Partial<NonNullable<ProductDetailComponent['trip']>> = {}) {
    const fixture = TestBed.createComponent(ProductDetailComponent);
    fixture.componentInstance.trip = {
      slug: 'marrocos', title: 'Descubra o Marrocos', menuIds: [], destination: 'Marrocos', date: '', duration: '9 dias',
      price: '€ 1.680,00', spots: '', showSpots: false, guide: '', coordinator: '', image: '/foto.jpg', summary: 'Descrição',
      highlights: [], itinerary: [], included: [], notIncluded: [], itineraryPdfUrl: '', itineraryPdfName: '',
      hasDepartures: true, departureCurrency: 'EUR', mealPlan: 'Café da manhã diário',
      departures: [
        { dates: ['2027-01-08', '2027-02-02'], price: 1680, singleSupplement: 985 },
        { dates: ['2027-03-12'], price: 1780, singleSupplement: null }
      ],
      departureNotes: ['Mínimo de 2 passageiros'],
      accommodations: [{ city: 'Fez', hotel: 'Hotel Sahrai', room: 'Deluxe Room' }],
      ...extra
    };
    fixture.detectChanges();
    return { page: fixture.nativeElement as HTMLElement, component: fixture.componentInstance, fixture };
  }

  it('mostra a tabela de saídas, a hospedagem e a próxima saída no topo', () => {
    const { page } = render();
    const rows = Array.from(page.querySelectorAll('.departures-table tbody tr'));
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('08 jan 2027');
    expect(rows[0].textContent).toContain('€ 1.680,00');
    expect(rows[0].textContent).toContain('€ 985,00');
    expect(rows[1].textContent).toContain('—');
    expect(page.querySelector('.hero-trip-date')?.textContent).toContain('Próxima saída');
    expect(page.querySelector('#hospedagem table')?.textContent).toContain('Hotel Sahrai');
    expect(page.textContent).toContain('Valores por pessoa, em euros (€).');
    expect(page.textContent).toContain('Mínimo de 2 passageiros');
    expect(page.querySelector('.booking-summary')?.textContent).toContain('Café da manhã diário');
  });

  it('numera a seção de saídas como 06 e empurra as seguintes', () => {
    const { page } = render();
    const headings = Array.from(page.querySelectorAll('.section-heading'))
      .map(heading => `${heading.querySelector('span')?.textContent?.trim()} ${heading.querySelector('h2')?.textContent?.trim()}`);
    expect(headings).toContain('06 Saídas e preços');
    expect(headings).toContain('07 Formas de pagamento');
    expect(headings).toContain('08 Política de cancelamento');
  });

  it('leva a data escolhida para a mensagem do WhatsApp', () => {
    const { page, component, fixture } = render();
    const select = page.querySelector('.booking-select select') as HTMLSelectElement;
    expect(select.options).toHaveLength(4);
    select.value = '2027-02-02';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(decodeURIComponent(component.whatsappLink)).toContain('Data de saída: 02/02/2027');
  });

  it('sem datas futuras, avisa e não mostra o seletor', () => {
    const { page } = render({ departures: [] });
    expect(page.querySelector('.departures-table')).toBeNull();
    expect(page.querySelector('.booking-select')).toBeNull();
    expect(page.textContent).toContain('As saídas cadastradas já aconteceram');
  });

  it('viagem de data única fica como antes', () => {
    const { page } = render({ hasDepartures: false, departures: [], accommodations: [], mealPlan: '', departureNotes: [] });
    expect(page.querySelector('#saidas')).toBeNull();
    expect(page.querySelector('.anchor-nav')).toBeNull();
    expect(page.querySelector('.booking-summary')).toBeNull();
    expect(page.querySelector('.hero-trip-date')?.textContent).toContain('Data da viagem');
  });
});
