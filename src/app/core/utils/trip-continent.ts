import { Trip } from '../models/trip.model';
import { inferTripScope } from './trip-scope';

/** Continente escolhido no cadastro da viagem (seção "Unitur pelo Mundo" da home). */
export interface TripContinent {
  /** Valor gravado em `Trip.continent` e usado no endereço (?continente=<id>). */
  id: string;
  label: string;
}

/** Lista fixa e ordem em que os continentes aparecem na home. */
export const TRIP_CONTINENTS: readonly TripContinent[] = [
  { id: 'brasil', label: 'Brasil' },
  { id: 'america-do-sul', label: 'América do Sul' },
  { id: 'america-central-e-caribe', label: 'América Central e Caribe' },
  { id: 'america-do-norte', label: 'América do Norte' },
  { id: 'europa', label: 'Europa' },
  { id: 'oriente-medio', label: 'Oriente Médio' },
  { id: 'africa', label: 'África' },
  { id: 'asia', label: 'Ásia' },
  { id: 'oceania', label: 'Oceania' }
];

/**
 * Países e regiões (minúsculas, sem acento) que indicam cada continente. Só
 * serve para viagens antigas, cadastradas antes do campo `continent`, e para
 * sugerir o continente quando o país é digitado no formulário.
 */
const CONTINENT_HINTS: Record<string, string[]> = {
  'brasil': ['brasil', 'brazil'],
  'america-do-sul': [
    'america do sul', 'argentina', 'chile', 'uruguai', 'paraguai', 'bolivia', 'peru', 'equador',
    'colombia', 'venezuela', 'patagonia', 'guiana', 'suriname'
  ],
  'america-central-e-caribe': [
    'america central', 'caribe', 'costa rica', 'panama', 'guatemala', 'cuba', 'republica dominicana',
    'punta cana', 'aruba', 'curacao', 'jamaica', 'bahamas', 'honduras', 'nicaragua', 'el salvador',
    'belize', 'porto rico'
  ],
  'america-do-norte': [
    'america do norte', 'estados unidos', 'eua', 'canada', 'mexico', 'alasca', 'nova york', 'orlando',
    'miami', 'havai'
  ],
  'europa': [
    'europa', 'italia', 'roma', 'vaticano', 'portugal', 'fatima', 'espanha', 'santiago de compostela',
    'franca', 'lourdes', 'paris', 'alemanha', 'polonia', 'croacia', 'bosnia', 'medjugorje', 'suica',
    'austria', 'hungria', 'eslovaquia', 'republica tcheca', 'tchequia', 'inglaterra', 'escocia',
    'irlanda', 'reino unido', 'londres', 'belgica', 'holanda', 'paises baixos', 'grecia', 'lituania',
    'letonia', 'estonia', 'finlandia', 'dinamarca', 'noruega', 'suecia', 'islandia', 'montenegro',
    'albania', 'bulgaria', 'romenia', 'servia', 'eslovenia', 'malta', 'monaco', 'luxemburgo', 'russia',
    'ucrania', 'balcas', 'nordicos', 'balticos', 'turquia'
  ],
  'oriente-medio': [
    'oriente medio', 'israel', 'terra santa', 'jerusalem', 'jordania', 'emirados', 'dubai', 'abu dhabi',
    'catar', 'qatar', 'arabia', 'libano'
  ],
  'africa': [
    'africa', 'egito', 'marrocos', 'tanzania', 'quenia', 'botsuana', 'zimbabue', 'zambia', 'namibia',
    'mocambique', 'tunisia', 'madagascar'
  ],
  'asia': [
    'asia', 'japao', 'china', 'tailandia', 'india', 'vietna', 'camboja', 'coreia', 'indonesia', 'bali',
    'malasia', 'singapura', 'filipinas', 'nepal', 'sri lanka', 'hong kong', 'macau', 'cazaquistao',
    'quirguistao', 'uzbequistao'
  ],
  'oceania': ['oceania', 'australia', 'nova zelandia', 'fiji', 'taiti', 'polinesia']
};

type TripContinentFields = Partial<Pick<Trip, 'continent' | 'country' | 'destination' | 'scope'>>;

function normalize(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Continente pelo id (ou undefined se o id não existe). */
export function continentById(id: string | null | undefined): TripContinent | undefined {
  return TRIP_CONTINENTS.find(continent => continent.id === id);
}

/**
 * Deduz o continente pelo país/destino. Viagem nacional é "Brasil". Com vários
 * países ("Israel e Itália"), vale o primeiro citado. Devolve '' quando nenhum
 * país conhecido aparece.
 */
export function inferTripContinent(trip: TripContinentFields): string {
  if (trip.scope === 'nacional') return 'brasil';

  const text = normalize(`${trip.country || ''} ${trip.destination || ''}`);
  if (!text) return '';

  const byCountry = continentFromCountries(text);
  if (byCountry) return byCountry;

  // Nenhum país conhecido: cidades e estados brasileiros ("Gramado", "Aparecida").
  return !trip.scope && inferTripScope(trip) === 'nacional' ? 'brasil' : '';
}

/** Continente do primeiro país conhecido citado no texto (já normalizado), ou ''. */
function continentFromCountries(text: string): string {
  let best: { id: string; index: number; length: number } | null = null;
  for (const [id, hints] of Object.entries(CONTINENT_HINTS)) {
    for (const hint of hints) {
      const match = new RegExp(`(?:^|[^a-z])${hint}(?:[^a-z]|$)`).exec(text);
      if (!match) continue;
      const index = match.index + (match[0].startsWith(hint) ? 0 : 1);
      if (!best || index < best.index || (index === best.index && hint.length > best.length)) {
        best = { id, index, length: hint.length };
      }
    }
  }
  return best?.id || '';
}

/** Continente da viagem: o escolhido no cadastro ou, nas antigas, o deduzido pelo país. */
export function tripContinent(trip: TripContinentFields): string {
  return continentById(trip.continent) ? trip.continent! : inferTripContinent(trip);
}
