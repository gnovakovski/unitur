import { FormBuilder } from '@angular/forms';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { ViagemFormComponent } from './viagem-form.component';

describe('ViagemFormComponent anexo PDF', () => {
  afterEach(() => vi.restoreAllMocks());
  let component: ViagemFormComponent;
  const trips = { createTrip: vi.fn(), updateTrip: vi.fn(), getTrip: vi.fn() };
  const uploads = { validatePdf: vi.fn(), uploadTripPdf: vi.fn(), uploadToEntity: vi.fn() };
  const router = { navigate: vi.fn() };
  const pdf = () => new File(['%PDF-1.7'], 'roteiro.pdf', { type: 'application/pdf' });
  beforeEach(() => {
    vi.clearAllMocks();
    trips.createTrip.mockReturnValue(of({ id: 123 }));
    trips.updateTrip.mockReturnValue(of({ id: 123 }));
    uploads.uploadTripPdf.mockReturnValue(of({ url: 'https://storage.example/novo.pdf', filename: 'roteiro.pdf' }));
    uploads.uploadToEntity.mockReturnValue(of({ url: 'https://storage.example/compartilhamento.jpg' }));
    component = new ViagemFormComponent(new FormBuilder(), trips as never, uploads as never, {} as never,
      router as never, {} as never, { markForCheck: vi.fn() } as never, {} as never, {} as never);
    component.tripForm.patchValue({ title: 'Viagem teste', menuIds: ['curadoria'], country: 'Brasil', continent: 'brasil',
      period: 'Novembro', startDate: '2026-11-22', price: 150, shortDescription: 'Chamada', description: 'Descrição' });
    component.selectedMenuIds.add('curadoria');
  });

  it('envia a imagem de compartilhamento e grava somente a URL retornada', async () => {
    const image = new File(['imagem'], 'compartilhamento.jpg', { type: 'image/jpeg' });
    component.tripForm.patchValue({ ogImage: image });
    await component.saveTrip();
    expect(trips.createTrip.mock.calls[0][0].ogImage).toBe('');
    expect(uploads.uploadToEntity).toHaveBeenCalledWith(image, 'viagens', 123);
    expect(trips.updateTrip).toHaveBeenCalledWith(123, { ogImage: 'https://storage.example/compartilhamento.jpg' }, true);
  });

  it('preserva a imagem já cadastrada quando outros campos são alterados', async () => {
    component.tripForm.patchValue({ ogImage: 'https://storage.example/atual.jpg' });
    await component.saveTrip();
    expect(trips.createTrip.mock.calls[0][0].ogImage).toBe('https://storage.example/atual.jpg');
    expect(uploads.uploadToEntity).not.toHaveBeenCalled();
  });

  it('limpa a imagem de compartilhamento ao remover o anexo para usar o fallback', async () => {
    component.tripForm.patchValue({ mainImage: 'https://storage.example/capa.jpg', ogImage: null });
    await component.saveTrip();
    expect(trips.createTrip.mock.calls[0][0]).toMatchObject({ mainImage: 'https://storage.example/capa.jpg', ogImage: '' });
    expect(uploads.uploadToEntity).not.toHaveBeenCalled();
  });

  it('mantém a imagem publicada se o upload de substituição falhar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    component.isEditMode = true;
    component.tripId = 123;
    trips.getTrip.mockReturnValue(of({ ...component.tripForm.getRawValue(), id: 123, startDate: new Date(2026, 10, 22),
      ogImage: 'https://storage.example/atual.jpg' }));
    component.loadTrip(123);
    component.tripForm.patchValue({ ogImage: new File(['imagem'], 'nova.jpg', { type: 'image/jpeg' }) });
    uploads.uploadToEntity.mockReturnValueOnce(throwError(() => new Error('Falha no Storage')));
    await expect(component.saveTrip()).rejects.toThrow('Falha no Storage');
    expect(trips.updateTrip.mock.calls[0][1].ogImage).toBe('https://storage.example/atual.jpg');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('vincula o upload à viagem criada sem enviar File ao Firestore', async () => {
    const file = pdf();
    component.tripForm.patchValue({ itineraryPdf: file });
    await component.saveTrip();
    expect(trips.createTrip.mock.calls[0][0]).not.toHaveProperty('itineraryPdf');
    expect(uploads.uploadTripPdf).toHaveBeenCalledWith(file, 123);
    expect(trips.updateTrip).toHaveBeenCalledWith(123, {
      itineraryPdfUrl: 'https://storage.example/novo.pdf', itineraryPdfName: 'roteiro.pdf'
    }, true);
    expect(router.navigate).toHaveBeenCalledWith(['/admin/viagens']);
  });

  it('preserva o anexo existente ao editar outros campos', async () => {
    component.isEditMode = true;
    component.tripId = 123;
    component.tripForm.patchValue({ itineraryPdfUrl: 'https://storage.example/antigo.pdf', itineraryPdfName: 'antigo.pdf' });
    await component.saveTrip();
    expect(trips.updateTrip.mock.calls[0][1].itineraryPdfUrl).toBe('https://storage.example/antigo.pdf');
    expect(uploads.uploadTripPdf).not.toHaveBeenCalled();
  });

  it('remove o vínculo do PDF somente ao salvar', async () => {
    component.tripForm.patchValue({ itineraryPdfUrl: 'https://storage.example/antigo.pdf', itineraryPdfName: 'antigo.pdf' });
    component.removeItineraryPdf();
    expect(trips.updateTrip).not.toHaveBeenCalled();
    expect(component.tripForm.dirty).toBe(true);
    await component.saveTrip();
    expect(trips.createTrip.mock.calls[0][0]).toMatchObject({ itineraryPdfUrl: '', itineraryPdfName: '' });
  });

  it('mantém o PDF antigo quando a substituição falha e evita duplicar a viagem na nova tentativa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    component.tripForm.patchValue({ itineraryPdf: pdf(), itineraryPdfUrl: 'https://storage.example/antigo.pdf', itineraryPdfName: 'antigo.pdf' });
    uploads.uploadTripPdf.mockReturnValueOnce(throwError(() => new Error('falha no upload')));
    await expect(component.saveTrip()).rejects.toThrow('falha no upload');
    expect(router.navigate).not.toHaveBeenCalled();
    expect(component.tripForm.get('itineraryPdfUrl')?.value).toBe('https://storage.example/antigo.pdf');
    await component.saveTrip();
    expect(trips.createTrip).toHaveBeenCalledTimes(1);
    expect(trips.updateTrip).toHaveBeenCalledWith(123, expect.objectContaining({ itineraryPdfUrl: 'https://storage.example/antigo.pdf' }), true);
  });
});

describe('ViagemFormComponent cotação e continente', () => {
  let component: ViagemFormComponent;
  const trips = { createTrip: vi.fn(), updateTrip: vi.fn(), getTrip: vi.fn() };
  const rates = { getCurrencyRate: vi.fn() };
  const router = { navigate: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    trips.createTrip.mockReturnValue(of({ id: 123 }));
    rates.getCurrencyRate.mockReturnValue(of({ value: 6.21, updatedAt: null }));
    component = new ViagemFormComponent(new FormBuilder(), trips as never, {} as never, rates as never,
      router as never, {} as never, { markForCheck: vi.fn() } as never, {} as never, {} as never);
    component.tripForm.patchValue({ title: 'México', menuIds: ['regulares'], country: 'México', continent: 'america-do-norte',
      period: 'Maio', startDate: '2027-05-10', shortDescription: 'Chamada', description: 'Descrição',
      // Sem o ngOnInit o preço não é calculado ao digitar; o saveTrip recalcula pela cotação.
      foreignCurrency: 'USD', foreignPrice: 'US$ 4.290,00', price: 1 });
    component.selectedMenuIds.add('regulares');
  });

  it('Grupo Unitur: grava o preço em reais pela cotação da Unitur', async () => {
    await component.saveTrip();
    expect(trips.createTrip.mock.calls[0][0]).toMatchObject({
      uniturGroup: true, foreignPrice: 4290, price: 26640.9, foreignExchangeRate: 6.21
    });
  });

  it('outra operadora: salva sem preço em reais e sem cotação', async () => {
    component.tripForm.patchValue({ uniturGroup: false });
    await component.saveTrip();
    expect(component.isForeignOnly).toBe(true);
    expect(component.foreignOnlyPriceLabel).toBe('US$ 4.290,00');
    expect(trips.createTrip.mock.calls[0][0]).toMatchObject({
      uniturGroup: false, foreignPrice: 4290, price: 0, foreignExchangeRate: null
    });
  });

  it('outra operadora ainda exige o valor na moeda estrangeira', async () => {
    component.tripForm.patchValue({ uniturGroup: false, foreignPrice: '' });
    await component.saveTrip();
    expect(trips.createTrip).not.toHaveBeenCalled();
  });

  it('exige o continente', async () => {
    component.tripForm.patchValue({ continent: '' });
    await component.saveTrip();
    expect(trips.createTrip).not.toHaveBeenCalled();
  });
});

describe('ViagemFormComponent saídas regulares', () => {
  let component: ViagemFormComponent;
  const trips = { createTrip: vi.fn(), updateTrip: vi.fn(), getTrip: vi.fn() };
  const rates = { getCurrencyRate: vi.fn() };
  const router = { navigate: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    trips.createTrip.mockReturnValue(of({ id: 123 }));
    rates.getCurrencyRate.mockReturnValue(of({ value: 6.5, updatedAt: null }));
    component = new ViagemFormComponent(new FormBuilder(), trips as never, {} as never, rates as never,
      router as never, {} as never, { markForCheck: vi.fn() } as never, {} as never, {} as never);
    component.tripForm.patchValue({ title: 'Descubra o Marrocos', menuIds: ['saidas'], country: 'Marrocos', continent: 'africa',
      period: 'Saídas de nov/2026 a out/2027', startDate: '2026-11-15', shortDescription: 'Chamada', description: 'Descrição',
      foreignCurrency: 'EUR', foreignPrice: '1.680,00', uniturGroup: false, price: 1, mealPlan: '  Café da manhã diário  ' });
    component.selectedMenuIds.add('saidas');
  });

  it('grava as faixas de datas e preços e a tabela de hotéis', async () => {
    component.addDepartureGroup();
    component.updateDepartureGroup(0, 'datesText', '15/11/2026 – 11/12/2026 – 08/01/2027');
    component.updateDepartureGroup(0, 'price', '1.680,00');
    component.updateDepartureGroup(0, 'singleSupplement', '985');
    component.addAccommodationRow();
    component.updateAccommodationRow(0, 'city', 'Casablanca');
    component.updateAccommodationRow(0, 'hotel', 'Barceló Anfa');
    component.addAccommodationRow(); // linha vazia é descartada

    await component.saveTrip();

    expect(trips.createTrip.mock.calls[0][0]).toMatchObject({
      departures: [{ dates: ['2026-11-15', '2026-12-11', '2027-01-08'], price: 1680, singleSupplement: 985 }],
      accommodations: [{ city: 'Casablanca', hotel: 'Barceló Anfa' }],
      mealPlan: 'Café da manhã diário'
    });
  });

  it('não salva com data de saída inválida e diz qual é', async () => {
    component.addDepartureGroup();
    component.updateDepartureGroup(0, 'datesText', '15/11/2026, 31/02/2027');
    expect(component.canSaveTrip).toBe(false);
    await expect(component.saveTrip()).rejects.toThrow('31/02/2027');
    expect(component.error).toContain('faixa 1');
    expect(trips.createTrip).not.toHaveBeenCalled();
  });

  it('carrega as faixas salvas no formato do catálogo', () => {
    trips.getTrip.mockReturnValue(of({
      ...component.tripForm.getRawValue(), id: 123, startDate: new Date(2026, 10, 15),
      departures: [{ dates: ['2026-11-15', '2027-01-08'], price: 1680, singleSupplement: null }],
      accommodations: [{ city: 'Fes', hotel: 'Hotel Sahrai', room: 'Deluxe Room' }]
    }));
    component.loadTrip(123);
    expect(component.departureGroups).toEqual([
      { label: '', datesText: '15/11/2026, 08/01/2027', price: '1.680,00', singleSupplement: '' }
    ]);
    expect(component.accommodationRows).toEqual([{ city: 'Fes', hotel: 'Hotel Sahrai', room: 'Deluxe Room' }]);
  });
});
