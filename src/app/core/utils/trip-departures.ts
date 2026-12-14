import { Trip, TripAccommodation, TripDepartureGroup } from '../models/trip.model';
import { formatForeignAmount, parseForeignAmount } from './currency-format';

/**
 * Saídas regulares/garantidas: a mesma viagem com várias datas de partida,
 * agrupadas por preço como nos catálogos das operadoras
 * ("15/11/2026 – 11/12/2026 – 08/01/2027 ... 1.680,00 €").
 *
 * As datas são guardadas como texto `yyyy-mm-dd` (sem fuso horário), para
 * "15/11/2026" nunca virar 14/11 no navegador ou no servidor.
 */

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** dd/mm/aaaa, dd.mm.aaaa, dd/mm/aa ou aaaa-mm-dd. */
const DATE_TOKEN = /(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})(?!\d)|(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;

export interface ParsedDepartureDates {
  /** Datas válidas, em ordem e sem repetição (yyyy-mm-dd). */
  dates: string[];
  /** Trechos digitados que não são datas válidas (ex.: "31/02/2027"). */
  invalid: string[];
}

/** Data de saída com o preço da faixa dela, para o seletor do botão de reserva. */
export interface DepartureOption {
  date: string;
  label?: string;
  price: number | null;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function isoFromParts(year: number, month: number, day: number): string | null {
  const full = year < 100 ? 2000 + year : year;
  const date = new Date(Date.UTC(full, month - 1, day));
  const valid = date.getUTCFullYear() === full && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? `${full}-${pad(month)}-${pad(day)}` : null;
}

export function isIsoDate(value: unknown): value is string {
  const match = typeof value === 'string' ? ISO_DATE.exec(value) : null;
  return !!match && isoFromParts(Number(match[1]), Number(match[2]), Number(match[3])) === value;
}

/**
 * Lê as datas digitadas ou coladas do catálogo. Aceita qualquer separador
 * entre elas (vírgula, traço, quebra de linha, "e"): o que sobrar e não for
 * separador volta em `invalid`, para o painel avisar.
 */
export function parseDepartureDates(text: string): ParsedDepartureDates {
  const source = String(text || '');
  const dates = new Set<string>();
  const invalid: string[] = [];

  for (const match of source.matchAll(DATE_TOKEN)) {
    const iso = match[4]
      ? isoFromParts(Number(match[4]), Number(match[5]), Number(match[6]))
      : isoFromParts(Number(match[3]), Number(match[2]), Number(match[1]));
    if (iso) dates.add(iso);
    else invalid.push(match[0]);
  }

  const leftover = source
    .replace(DATE_TOKEN, ' ')
    .replace(/(^|\s)e(?=\s|$)/gi, ' ')
    .replace(/[\s,;|/–—-]+/g, ' ')
    .trim();
  if (leftover) invalid.push(...leftover.split(' '));

  return { dates: [...dates].sort(), invalid };
}

/** "2026-11-15" → "15/11/2026". */
export function formatDepartureDate(iso: string): string {
  const match = ISO_DATE.exec(iso || '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

/** "2026-11-15" → "15 nov 2026" (chips da tabela de saídas). */
export function formatDepartureDateShort(iso: string): string {
  const match = ISO_DATE.exec(iso || '');
  return match ? `${match[3]} ${MONTHS[Number(match[2]) - 1]} ${match[1]}` : '';
}

/** Data de hoje (fuso local) em yyyy-mm-dd. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function toAmount(value: unknown): number | null {
  return parseForeignAmount(value as number | string | undefined);
}

/**
 * Normaliza o que veio do Firestore ou do formulário: datas válidas e
 * ordenadas, preços numéricos e nenhuma faixa vazia.
 */
export function normalizeDepartureGroups(value: unknown): TripDepartureGroup[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(item => {
      const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const label = String(raw['label'] ?? '').trim();
      const dates = Array.isArray(raw['dates'])
        ? [...new Set(raw['dates'].filter(isIsoDate))].sort()
        : [];
      const group: TripDepartureGroup = {
        dates,
        price: toAmount(raw['price']),
        singleSupplement: toAmount(raw['singleSupplement'])
      };
      if (label) group.label = label;
      return group;
    })
    .filter(group => group.dates.length > 0 || !!group.label);
}

/**
 * Faixas que ainda têm saída a partir de hoje. Datas passadas somem sozinhas
 * do site; faixa sem data (ex.: "Saídas diárias") continua sempre visível.
 */
export function upcomingDepartureGroups(groups: TripDepartureGroup[], today = todayIso()): TripDepartureGroup[] {
  return groups
    .map(group => ({ ...group, dates: group.dates.filter(date => date >= today) }))
    .filter(group => group.dates.length > 0 || !!group.label);
}

/** Todas as próximas datas, em ordem, cada uma com o preço da sua faixa. */
export function departureOptions(groups: TripDepartureGroup[]): DepartureOption[] {
  return groups
    .flatMap(group => group.dates.map(date => ({ date, label: group.label, price: group.price ?? null })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Menor preço em apto duplo entre as faixas informadas. */
export function lowestDeparturePrice(groups: TripDepartureGroup[]): number | null {
  const prices = groups.map(group => group.price).filter((price): price is number => !!price && price > 0);
  return prices.length ? Math.min(...prices) : null;
}

/** "2027-01-08" → 08/01/2027 ao meio-dia local (meio-dia: nenhum fuso muda o dia). */
function dateFromIso(iso: string, addDays = 0): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day + addDays, 12);
}

type DepartureScheduleFields = Pick<Trip, 'departures' | 'duration' | 'startDate' | 'endDate' | 'price' | 'foreignPrice' | 'foreignCurrency'>;

/**
 * Viagem com saídas regulares: a data (início e fim) e o preço "a partir de"
 * passam a vir das saídas cadastradas, e não dos campos de data única do
 * formulário. Com isso a ordenação das listagens, os cards, o painel de
 * reserva e o JSON-LD acompanham o calendário sozinhos, sem a equipe ter de
 * atualizar a viagem a cada saída que passa:
 *  - início = próxima saída (ou a última, quando todas já passaram, para a
 *    viagem ir para o fim da listagem junto com as encerradas);
 *  - fim = início + duração;
 *  - preço = o menor entre as faixas que ainda têm saída, na moeda da viagem
 *    (`foreignPrice`) ou em reais (`price`) quando ela não tem moeda. Sem faixa
 *    futura com preço, fica o valor cadastrado.
 *
 * Viagem sem saídas volta como está (o mesmo objeto).
 */
export function applyDepartureSchedule<T extends DepartureScheduleFields>(trip: T, today = todayIso()): T {
  const groups = normalizeDepartureGroups(trip?.departures);
  if (groups.length === 0) return trip;

  const result = { ...trip };
  const upcoming = upcomingDepartureGroups(groups, today);
  const allDates = groups.flatMap(group => group.dates).sort();
  const anchor = departureOptions(upcoming)[0]?.date || allDates[allDates.length - 1];
  if (anchor) {
    const days = Math.max(1, Math.round(Number(trip.duration) || 1));
    result.startDate = dateFromIso(anchor);
    result.endDate = dateFromIso(anchor, days - 1);
  }

  const lowest = lowestDeparturePrice(upcoming);
  if (lowest) {
    if (String(trip.foreignCurrency || '').trim()) result.foreignPrice = lowest;
    else result.price = lowest;
  }
  return result;
}

/** Valor na moeda da viagem (`foreignCurrency`) ou em reais quando ela não tem moeda. */
export function formatDeparturePrice(amount: number | null | undefined, currency?: string): string {
  if (!amount || amount <= 0) return '';
  return formatForeignAmount(amount, currency || 'BRL');
}

/** Linhas da tabela de hotéis com pelo menos cidade ou hotel preenchidos. */
export function normalizeAccommodations(value: unknown): TripAccommodation[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(item => {
      const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const row: TripAccommodation = {
        city: String(raw['city'] ?? '').trim(),
        hotel: String(raw['hotel'] ?? '').trim()
      };
      const room = String(raw['room'] ?? '').trim();
      if (room) row.room = room;
      return row;
    })
    .filter(row => row.city || row.hotel);
}
