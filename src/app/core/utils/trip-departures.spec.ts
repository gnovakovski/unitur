import { describe, expect, it } from 'vitest';
import {
  applyDepartureSchedule,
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

describe('applyDepartureSchedule', () => {
  // Faixas do catálogo do Marrocos: a mais barata tem saídas em jan, fev e jun/2027.
  const marrocos = {
    duration: 9,
    startDate: new Date(2027, 0, 8, 3),
    endDate: new Date(2027, 0, 8, 3),
    price: 0,
    foreignPrice: 1680,
    foreignCurrency: 'EUR',
    departures: [
      { dates: ['2026-11-15', '2026-12-11', '2027-01-08', '2027-02-02', '2027-06-04'], price: 1680, singleSupplement: 985 },
      { dates: ['2027-03-12', '2027-04-09', '2027-05-07', '2027-09-10', '2027-10-08'], price: 1780, singleSupplement: 1060 }
    ]
  };
  const day = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

  it('usa a próxima saída como data da viagem, mesmo com a data digitada já vencida', () => {
    const trip = applyDepartureSchedule(marrocos, '2027-01-09');
    expect(day(trip.startDate)).toEqual([2027, 2, 2]);
    expect(day(trip.endDate)).toEqual([2027, 2, 10]);
    expect(trip.foreignPrice).toBe(1680);
  });

  it('"a partir de" acompanha o menor preço que ainda tem saída', () => {
    const trip = applyDepartureSchedule(marrocos, '2027-06-05');
    expect(day(trip.startDate)).toEqual([2027, 9, 10]);
    expect(trip.foreignPrice).toBe(1780);
  });

  it('com todas as saídas passadas, fica na última (vai para o fim da listagem) e mantém o preço cadastrado', () => {
    const trip = applyDepartureSchedule(marrocos, '2027-12-01');
    expect(day(trip.startDate)).toEqual([2027, 10, 8]);
    expect(trip.foreignPrice).toBe(1680);
  });

  it('viagem em reais: o preço vai para o campo em reais', () => {
    const trip = applyDepartureSchedule({ ...marrocos, foreignCurrency: '', foreignPrice: undefined, price: 9000 }, '2027-01-01');
    expect(trip.price).toBe(1680);
    expect(trip.foreignPrice).toBeUndefined();
  });

  it('faixa só com nome ("Saídas diárias") define o preço e mantém a data cadastrada', () => {
    const trip = applyDepartureSchedule({ ...marrocos, departures: [{ label: 'Saídas diárias', dates: [], price: 1500 }] }, '2027-01-01');
    expect(trip.startDate).toBe(marrocos.startDate);
    expect(trip.foreignPrice).toBe(1500);
  });

  it('viagem sem saídas volta exatamente como está', () => {
    const single = { ...marrocos, departures: [] };
    expect(applyDepartureSchedule(single, '2027-01-01')).toBe(single);
  });
});
