import { describe, expect, it } from 'vitest';
import {
  departureOptions,
  formatDepartureDate,
  formatDepartureDateShort,
  formatDeparturePrice,
  lowestDeparturePrice,
  normalizeAccommodations,
  normalizeDepartureGroups,
  parseDepartureDates,
  todayIso,
  upcomingDepartureGroups
} from './trip-departures';

describe('parseDepartureDates', () => {
  it('lê as datas coladas do catálogo, com traço longo e quebra de linha', () => {
    const parsed = parseDepartureDates('15/11/2026 – 11/12/2026 – 08/01/2027\n02/02/2027 – 04/06/2027');
    expect(parsed.dates).toEqual(['2026-11-15', '2026-12-11', '2027-01-08', '2027-02-02', '2027-06-04']);
    expect(parsed.invalid).toEqual([]);
  });

  it('aceita vírgula, "e", ano com 2 dígitos e formato ISO, sem repetir datas', () => {
    const parsed = parseDepartureDates('10/09/27, 08.10.2027 e 2027-09-10');
    expect(parsed.dates).toEqual(['2027-09-10', '2027-10-08']);
    expect(parsed.invalid).toEqual([]);
  });

  it('aponta data impossível e texto que não é data', () => {
    const parsed = parseDepartureDates('31/02/2027, 15/11/2026, abril');
    expect(parsed.dates).toEqual(['2026-11-15']);
    expect(parsed.invalid).toEqual(['31/02/2027', 'abril']);
  });

  it('texto vazio não tem datas nem erros', () => {
    expect(parseDepartureDates('  ')).toEqual({ dates: [], invalid: [] });
  });
});

describe('formatação', () => {
  it('formata datas sem passar por fuso horário', () => {
    expect(formatDepartureDate('2026-11-15')).toBe('15/11/2026');
    expect(formatDepartureDateShort('2027-01-08')).toBe('08 jan 2027');
    expect(todayIso(new Date(2026, 11, 11, 23, 30))).toBe('2026-12-11');
  });

  it('formata o preço na moeda da viagem ou em reais', () => {
    expect(formatDeparturePrice(1680, 'EUR')).toBe('€ 1.680,00');
    expect(formatDeparturePrice(2915, '')).toBe('R$ 2.915,00');
    expect(formatDeparturePrice(null, 'EUR')).toBe('');
  });
});

describe('faixas de saídas', () => {
  const groups = normalizeDepartureGroups([
    { dates: ['2027-06-04', '2026-11-15', 'lixo'], price: '1.680,00', singleSupplement: 985 },
    { dates: ['2026-12-01'], price: 1780 },
    { label: 'Saídas diárias até 31/03/2028', dates: [], price: 9739 },
    { label: '', dates: [] }
  ]);

  it('normaliza datas, preços e descarta faixas vazias', () => {
    expect(groups).toEqual([
      { dates: ['2026-11-15', '2027-06-04'], price: 1680, singleSupplement: 985 },
      { dates: ['2026-12-01'], price: 1780, singleSupplement: null },
      { label: 'Saídas diárias até 31/03/2028', dates: [], price: 9739, singleSupplement: null }
    ]);
  });

  it('esconde datas passadas, mas mantém faixas sem data', () => {
    const upcoming = upcomingDepartureGroups(groups, '2026-12-11');
    expect(upcoming.map(group => group.dates)).toEqual([['2027-06-04'], []]);
    expect(upcoming[1].label).toBe('Saídas diárias até 31/03/2028');
  });

  it('lista as próximas datas em ordem com o preço da faixa', () => {
    expect(departureOptions(groups).map(option => [option.date, option.price])).toEqual([
      ['2026-11-15', 1680],
      ['2026-12-01', 1780],
      ['2027-06-04', 1680]
    ]);
  });

  it('acha o menor preço', () => {
    expect(lowestDeparturePrice(groups)).toBe(1680);
    expect(lowestDeparturePrice([])).toBeNull();
  });
});

describe('normalizeAccommodations', () => {
  it('mantém só linhas com cidade ou hotel', () => {
    expect(normalizeAccommodations([
      { city: ' Fes ', hotel: 'Hotel Sahrai', room: 'Deluxe Room' },
      { city: '', hotel: '', room: 'Patio Room' },
      { city: 'Merzouga', hotel: 'Merzouga Luxury Camp' }
    ])).toEqual([
      { city: 'Fes', hotel: 'Hotel Sahrai', room: 'Deluxe Room' },
      { city: 'Merzouga', hotel: 'Merzouga Luxury Camp' }
    ]);
  });
});
