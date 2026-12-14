import { firstValueFrom, lastValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDocs, setDoc } from 'firebase/firestore/lite';
import { TripService } from './trip.service';

vi.mock('firebase/firestore/lite', () => ({
  doc: vi.fn(() => 'trip-doc'), setDoc: vi.fn(),
  collection: vi.fn(), deleteDoc: vi.fn(), getDoc: vi.fn(), getDocs: vi.fn(),
  limit: vi.fn(), query: vi.fn(), startAfter: vi.fn()
}));

describe('TripService persistência do PDF', () => {
  let service: TripService;
  const storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(setDoc).mockResolvedValue(undefined);
    service = new TripService({ firestore: {}, withTimeout: (promise: Promise<unknown>) => promise } as never, storage as never);
  });

  it('persiste URL e nome do PDF ao criar a viagem', async () => {
    const trip = await firstValueFrom(service.createTrip({ title: 'Viagem', categoryId: 0,
      itineraryPdfUrl: 'https://storage.example/roteiro.pdf', itineraryPdfName: 'Roteiro.pdf' }, true));
    expect(setDoc).toHaveBeenCalledWith('trip-doc', expect.objectContaining({
      itineraryPdfUrl: 'https://storage.example/roteiro.pdf', itineraryPdfName: 'Roteiro.pdf'
    }));
    expect(trip.itineraryPdfName).toBe('Roteiro.pdf');
  });

  it('permite remover o anexo gravando campos vazios na atualização', async () => {
    await firstValueFrom(service.updateTrip(123, { itineraryPdfUrl: '', itineraryPdfName: '' }, true));
    expect(setDoc).toHaveBeenCalledWith('trip-doc', expect.objectContaining({ itineraryPdfUrl: '', itineraryPdfName: '' }), { merge: true });
  });

  it('não confirma gravação só em cache quando o Firestore recusa o vínculo do PDF', async () => {
    vi.mocked(setDoc).mockRejectedValue(new Error('permission-denied'));
    await expect(firstValueFrom(service.updateTrip(123, { itineraryPdfUrl: 'https://storage.example/novo.pdf' }, true))).rejects.toThrow('permission-denied');
    await expect(firstValueFrom(service.createTrip({ title: 'Viagem' }, true))).rejects.toThrow('permission-denied');
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

describe('TripService saídas regulares nas listagens', () => {
  afterEach(() => vi.useRealTimers());

  it('ordena pela próxima saída e não pela data digitada, que já passou', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 20, 12));
    const unica = { id: 1, slug: 'unica', title: 'Data única', startDate: new Date(2027, 2, 1), duration: 5 };
    const marrocos = {
      id: 2, slug: 'marrocos', title: 'Marrocos', startDate: new Date(2027, 0, 8), duration: 9,
      foreignCurrency: 'EUR', foreignPrice: 1680,
      departures: [
        { dates: ['2027-01-08', '2027-02-02'], price: 1680 },
        { dates: ['2027-03-12'], price: 1780 }
      ]
    };
    vi.mocked(getDocs).mockResolvedValue({ docs: [unica, marrocos].map(trip => ({ data: () => trip })) } as never);
    const storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
    const service = new TripService({
      firestore: {}, withTimeout: (promise: Promise<unknown>) => promise, normalizeDates: <T>(data: T) => data
    } as never, storage as never);

    const result = await lastValueFrom(service.getTrips());

    expect(result.data.map(trip => trip.slug)).toEqual(['marrocos', 'unica']);
    const next = result.data[0].startDate;
    expect([next.getFullYear(), next.getMonth() + 1, next.getDate()]).toEqual([2027, 2, 2]);
  });
});
