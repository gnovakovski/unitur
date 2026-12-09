import { describe, expect, it } from 'vitest';
import { inferTripContinent, tripContinent } from './trip-continent';

describe('tripContinent', () => {
  it('usa o continente escolhido no cadastro', () => {
    expect(tripContinent({ continent: 'oriente-medio', country: 'Itália' })).toBe('oriente-medio');
  });

  it('ignora um valor que não é continente e deduz pelo país', () => {
    expect(tripContinent({ continent: 'marte', country: 'Itália' })).toBe('europa');
  });
});

describe('inferTripContinent (viagens antigas)', () => {
  it.each([
    ['Itália', 'europa'],
    ['FRANÇA, ESPANHA E PORTUGAL', 'europa'],
    ['México', 'america-do-norte'],
    ['Patagônia Argentina', 'america-do-sul'],
    ['Costa Rica', 'america-central-e-caribe'],
    ['Emirados Árabes Unidos', 'oriente-medio'],
    ['África do Sul, Botsuana, Zimbábue e Zâmbia', 'africa'],
    ['Ásia Central', 'asia'],
    ['Japão', 'asia']
  ])('%s → %s', (country, expected) => {
    expect(inferTripContinent({ country })).toBe(expected);
  });

  it('com vários países, vale o primeiro citado', () => {
    expect(inferTripContinent({ country: 'Israel e Itália' })).toBe('oriente-medio');
    expect(inferTripContinent({ country: 'Roma, Egito, Terra Santa' })).toBe('europa');
  });

  it('viagem nacional é Brasil', () => {
    expect(inferTripContinent({ country: 'Brasil' })).toBe('brasil');
    expect(inferTripContinent({ country: 'Gramado' })).toBe('brasil');
    expect(inferTripContinent({ country: 'Missões', scope: 'nacional' })).toBe('brasil');
  });

  it('"Paraguai" não é confundido com o Pará', () => {
    expect(inferTripContinent({ country: 'Paraguai' })).toBe('america-do-sul');
  });

  it('país desconhecido fica sem continente', () => {
    expect(inferTripContinent({ country: 'Atlântida', scope: 'internacional' })).toBe('');
    expect(inferTripContinent({ country: '' })).toBe('');
  });
});
