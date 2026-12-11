/** Faixa de saídas com o mesmo preço (ex.: "15/11/2026, 11/12/2026 ... € 1.680,00"). */
export interface TripDepartureGroup {
  /** Nome opcional da faixa, ex.: "Alta temporada" ou "Saídas diárias até 31/03/2028". */
  label?: string;
  /** Datas de partida (yyyy-mm-dd). As que já passaram somem do site sozinhas. */
  dates: string[];
  /** Preço por pessoa em apartamento duplo, na moeda da viagem. */
  price?: number | null;
  /** Suplemento por pessoa em apartamento individual, na mesma moeda. */
  singleSupplement?: number | null;
}

/** Linha da tabela de hospedagem de uma saída regular. */
export interface TripAccommodation {
  city: string;
  hotel: string;
  /** Categoria do quarto (ex.: "Deluxe Room"). */
  room?: string;
}

export interface Trip {
  id: number;
  title: string;
  slug: string;
  /**
   * @deprecated Mantido apenas para compatibilidade com viagens antigas.
   * A classificação por menu agora é feita por `menuIds`. Para docs legados
   * sem `menuIds`, o id do menu correspondente é inferido a partir deste campo.
   */
  tripType?: 'peregrinacao' | 'regular' | 'curadoria';
  /**
   * IDs dos menus do cabeçalho em que esta viagem deve aparecer.
   * São os mesmos `HeaderLink.id` configurados em Conteúdo > Cabeçalho.
   * Uma viagem pode aparecer em vários menus ao mesmo tempo.
   */
  menuIds?: string[];
  /**
   * Define a URL canônica da viagem (SEO):
   *   'nacional'      -> /roteiros-nacionais/<slug>/
   *   'internacional' -> /roteiros-internacionais/<slug>/
   * Para docs legados sem este campo, é inferido por `country` (ver tripScope()).
   */
  scope?: 'nacional' | 'internacional';
  /**
   * Tag exibida no card e na página da viagem. Guarda só o `TripTag.id`
   * (a frase e a cor vivem na coleção `tags`). null / ausente => sem tag.
   */
  tagId?: number | null;
  destination: string;
  country?: string;
  /**
   * Continente principal (id de `TRIP_CONTINENTS`, ex.: 'europa'). Agrupa a
   * viagem na seção "Unitur pelo Mundo" da home. Viagens antigas sem o campo
   * têm o continente deduzido pelo país (ver `tripContinent`).
   */
  continent?: string;
  period?: string;
  description: string;
  shortDescription: string;
  categoryId: number;
  category?: any;
  mainImage: string;
  mainImagePosition?: string; // ex.: "50% 30%" (object-position)
  mainImageFit?: 'cover' | 'contain'; // object-fit
  mainImageRotation?: number; // graus
  gallery: string[];
  startDate: Date;
  endDate: Date;
  duration: number; // em dias
  price: number;
  priceTagline?: string;
  /**
   * Mensagem que já vem preenchida no WhatsApp quando o cliente clica em
   * "Reservar agora". Vazio => usa o texto padrão com o nome da viagem
   * (ver `whatsappLink` em product-detail).
   */
  whatsappMessage?: string;
  /**
   * Valor na moeda estrangeira — é a FONTE DE VERDADE do preço quando existe.
   * O `price` em reais é sempre derivado dele com a cotação atual na hora de
   * exibir (ver `computeTripPrice`), para admin e site nunca divergirem.
   */
  foreignPrice?: number | string;
  foreignCurrency?: string;
  /** Cotação usada no último save. Só fallback, quando não há cotação atual. */
  foreignExchangeRate?: number | null;
  /**
   * Viagem de grupo da Unitur: o preço em reais é calculado com a cotação da
   * Unitur (`foreignPrice × cotação`). `false` = roteiro de outra operadora,
   * com câmbio próprio: o site mostra só o valor na moeda estrangeira, sem
   * converter. Ausente (viagens antigas) vale como `true`.
   */
  uniturGroup?: boolean;
  availableSpots: number;
  showAvailableSpots?: boolean;
  spiritualGuide?: string;
  coordinator?: string;
  operator?: string;
  experienceImages?: string[];
  hotels?: Array<{
    name: string;
    image: string;
  }>;
  /**
   * Formas de pagamento exibidas como blocos no detalhe da viagem.
   * Formato legado (string[]) ainda é aceito ao carregar — convertido para
   * blocos só com `title` em `mapFirestoreTrip` / form admin.
   */
  paymentMethods?: Array<{ title: string; description?: string }>;
  cancellationPolicy?: string;
  included: string[];
  notIncluded: string[];
  /**
   * Saídas regulares/garantidas: várias datas de partida agrupadas por preço,
   * como no catálogo da operadora. Os valores estão na moeda da viagem
   * (`foreignCurrency`; sem ela, em reais). Ausente/vazio => viagem de data
   * única, como antes (`startDate`).
   */
  departures?: TripDepartureGroup[];
  /** Hotéis previstos em tabela (cidade, hotel e quarto). Complementa as fotos de `hotels`. */
  accommodations?: TripAccommodation[];
  /** Regime de refeições do resumo (ex.: "Café da manhã diário e 2 jantares"). */
  mealPlan?: string;
  /** Observações sobre saídas e preços (suplementos, mínimo de passageiros...), uma por linha. */
  departureNotes?: string;
  itinerary?: string; // HTML ou Markdown
  /** PDF original anexado pela equipe e disponibilizado no detalhe da viagem. */
  itineraryPdfUrl?: string;
  itineraryPdfName?: string;
  status: 'active' | 'inactive' | 'draft';
  featured: boolean;
  /**
   * Controla se a viagem aparece nas seções da home. Ausente/undefined em
   * viagens antigas é tratado como `true` (compat: continuam aparecendo).
   * A home ainda limita a 6 por categoria; o restante fica só na listagem.
   */
  showOnHome?: boolean;
  // SEO (opcionais; fallback automático para title/shortDescription/mainImage)
  metaTitle?: string;
  metaDescription?: string;
  ogImage?: string;
  createdAt: Date;
  updatedAt: Date;
}
