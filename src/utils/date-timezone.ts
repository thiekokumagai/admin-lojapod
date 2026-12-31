/**
 * Utility functions for timezone resolution and date calculation
 * specifically for the store's operational day.
 */

export const DEFAULT_STORE_TIMEZONE = 'America/Campo_Grande';

export interface StoreLocationSettings {
  city?: string | null;
  state?: string | null;
  cep?: string | null;
  deliveryOriginCep?: string | null;
}

const normalizeLocationText = (value?: string | null): string =>
  String(value ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const STATE_NAME_TO_UF: Record<string, string> = {
  acre: 'AC',
  alagoas: 'AL',
  amapa: 'AP',
  amazonas: 'AM',
  bahia: 'BA',
  ceara: 'CE',
  'distrito federal': 'DF',
  'espirito santo': 'ES',
  goias: 'GO',
  maranhao: 'MA',
  'mato grosso': 'MT',
  'mato grosso do sul': 'MS',
  'minas gerais': 'MG',
  para: 'PA',
  paraiba: 'PB',
  parana: 'PR',
  pernambuco: 'PE',
  piaui: 'PI',
  'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN',
  'rio grande do sul': 'RS',
  rondonia: 'RO',
  roraima: 'RR',
  'santa catarina': 'SC',
  'sao paulo': 'SP',
  sergipe: 'SE',
  tocantins: 'TO',
};

const VALID_BR_UFS = new Set(Object.values(STATE_NAME_TO_UF));

const WESTERN_AM_CITIES = new Set([
  'atalaia do norte',
  'benjamin constant',
  'boca do acre',
  'eirunepe',
  'envira',
  'guajara',
  'ipixuna',
  'itamarati',
  'jutai',
  'labrea',
  'pauini',
  'sao paulo de olivenca',
  'tabatinga',
]);

const CITY_TIMEZONE_FALLBACK: Record<string, string> = {
  'campo grande': 'America/Campo_Grande',
  dourados: 'America/Campo_Grande',
  'tres lagoas': 'America/Campo_Grande',
  corumba: 'America/Campo_Grande',
  'ponta pora': 'America/Campo_Grande',
  navirai: 'America/Campo_Grande',
  'nova andradina': 'America/Campo_Grande',
  aquidauana: 'America/Campo_Grande',
  sidrolandia: 'America/Campo_Grande',
  paranaiba: 'America/Campo_Grande',
  maracaju: 'America/Campo_Grande',
  coxim: 'America/Campo_Grande',
  cuiaba: 'America/Cuiaba',
  'varzea grande': 'America/Cuiaba',
  rondonopolis: 'America/Cuiaba',
  sinop: 'America/Cuiaba',
  'tangara da serra': 'America/Cuiaba',
  caceres: 'America/Cuiaba',
  sorriso: 'America/Cuiaba',
  'lucas do rio verde': 'America/Cuiaba',
  'primavera do leste': 'America/Cuiaba',
  'barra do garcas': 'America/Cuiaba',
  manaus: 'America/Manaus',
  parintins: 'America/Manaus',
  itacoatiara: 'America/Manaus',
  manacapuru: 'America/Manaus',
  coari: 'America/Manaus',
  tefe: 'America/Manaus',
  'porto velho': 'America/Porto_Velho',
  'ji-parana': 'America/Porto_Velho',
  ariquemes: 'America/Porto_Velho',
  vilhena: 'America/Porto_Velho',
  cacoal: 'America/Porto_Velho',
  'boa vista': 'America/Boa_Vista',
  rorainopolis: 'America/Boa_Vista',
  'rio branco': 'America/Rio_Branco',
  'cruzeiro do sul': 'America/Rio_Branco',
  'sao paulo': 'America/Sao_Paulo',
  'rio de janeiro': 'America/Sao_Paulo',
  'belo horizonte': 'America/Sao_Paulo',
  curitiba: 'America/Sao_Paulo',
  'porto alegre': 'America/Sao_Paulo',
  florianopolis: 'America/Sao_Paulo',
  brasilia: 'America/Sao_Paulo',
  goiania: 'America/Sao_Paulo',
  salvador: 'America/Sao_Paulo',
  fortaleza: 'America/Sao_Paulo',
  recife: 'America/Sao_Paulo',
  belem: 'America/Sao_Paulo',
  'sao luis': 'America/Sao_Paulo',
  natal: 'America/Sao_Paulo',
  'joao pessoa': 'America/Sao_Paulo',
  maceio: 'America/Sao_Paulo',
  aracaju: 'America/Sao_Paulo',
  teresina: 'America/Sao_Paulo',
  vitoria: 'America/Sao_Paulo',
  palmas: 'America/Sao_Paulo',
  macapa: 'America/Sao_Paulo',
  campinas: 'America/Sao_Paulo',
  guarulhos: 'America/Sao_Paulo',
  santos: 'America/Sao_Paulo',
  londrina: 'America/Sao_Paulo',
  maringa: 'America/Sao_Paulo',
  joinville: 'America/Sao_Paulo',
  blumenau: 'America/Sao_Paulo',
  uberlandia: 'America/Sao_Paulo',
  'ribeirao preto': 'America/Sao_Paulo',
  sorocaba: 'America/Sao_Paulo',
  niteroi: 'America/Sao_Paulo',
  'duque de caxias': 'America/Sao_Paulo',
  'aparecida de goiania': 'America/Sao_Paulo',
  anapolis: 'America/Sao_Paulo',
};

function resolveUf(state?: string | null): string | null {
  const norm = normalizeLocationText(state);
  if (!norm) return null;
  const upper = norm.toUpperCase();
  if (VALID_BR_UFS.has(upper)) return upper;
  return STATE_NAME_TO_UF[norm] ?? null;
}

export function getTimezoneFromCepOrState(
  cep?: string | null,
  state?: string | null,
  city?: string | null,
): string {
  const cityNorm = normalizeLocationText(city);
  const uf = resolveUf(state);
  const cleanCep = cep ? String(cep).replace(/\D/g, '') : '';
  const prefix5 = cleanCep.length >= 5 ? parseInt(cleanCep.slice(0, 5), 10) : 0;

  // 1. Exceções municipais
  if (cityNorm === 'fernando de noronha' || (prefix5 >= 53990 && prefix5 <= 53999)) {
    return 'America/Noronha';
  }
  if (cityNorm && WESTERN_AM_CITIES.has(cityNorm) && (!uf || uf === 'AM')) {
    return 'America/Eirunepe';
  }

  // 2. Sigla do Estado (UF)
  if (uf) {
    if (uf === 'AC') return 'America/Rio_Branco';
    if (uf === 'MT') return 'America/Cuiaba';
    if (uf === 'MS') return 'America/Campo_Grande';
    if (uf === 'RO') return 'America/Porto_Velho';
    if (uf === 'RR') return 'America/Boa_Vista';
    if (uf === 'AM') return 'America/Manaus';
    return 'America/Sao_Paulo';
  }

  // 3. Faixa de CEP
  if (cleanCep.length >= 2) {
    const prefix2 = parseInt(cleanCep.slice(0, 2), 10);
    if (prefix2 === 69 && cleanCep.length >= 3 && cleanCep.charAt(2) === '9') {
      return 'America/Rio_Branco';
    }
    if (prefix5 >= 76800 && prefix5 <= 76999) return 'America/Porto_Velho';
    if (prefix5 >= 69300 && prefix5 <= 69399) return 'America/Boa_Vista';
    if (prefix2 === 69) return 'America/Manaus';
    if (prefix2 === 78) return 'America/Cuiaba';
    if (prefix2 === 79) return 'America/Campo_Grande';
    return 'America/Sao_Paulo';
  }

  // 4. Fallback por cidade conhecida
  if (cityNorm && CITY_TIMEZONE_FALLBACK[cityNorm]) {
    return CITY_TIMEZONE_FALLBACK[cityNorm];
  }

  return DEFAULT_STORE_TIMEZONE;
}

export function getStoreTimezone(settings?: StoreLocationSettings | null): string {
  if (!settings) return DEFAULT_STORE_TIMEZONE;
  return getTimezoneFromCepOrState(
    settings.deliveryOriginCep || settings.cep,
    settings.state,
    settings.city,
  );
}

export function getLocalDateKey(
  timeZone: string = DEFAULT_STORE_TIMEZONE,
  now: Date = new Date(),
): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Returns a Date in UTC that represents dateStr + timeStr in the given timezone.
 */
export function getUtcDateForLocalTime(
  dateStr: string,
  timeStr: string,
  timeZone = DEFAULT_STORE_TIMEZONE,
): Date {
  const baseUtc = new Date(`${dateStr}T${timeStr}Z`);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(baseUtc);
  const partMap: Record<string, string> = {};
  for (const p of parts) {
    partMap[p.type] = p.value;
  }

  const localAsUtc = new Date(
    `${partMap.year}-${partMap.month}-${partMap.day}T${partMap.hour}:${partMap.minute}:${partMap.second}.${partMap.fractionalSecond || '000'}Z`,
  );

  const offsetMs = baseUtc.getTime() - localAsUtc.getTime();
  return new Date(baseUtc.getTime() + offsetMs);
}

/**
 * Returns start of day (00:00:00.000) and end of day (23:59:59.999) in UTC ISO format,
 * along with the local YYYY-MM-DD date string, for today in the given timezone.
 */
export function getTodayRangeUtc(timeZone = DEFAULT_STORE_TIMEZONE): {
  startDateIso: string;
  endDateIso: string;
  todayYmd: string;
} {
  const todayYmd = getLocalDateKey(timeZone);
  const startOfDay = getUtcDateForLocalTime(todayYmd, '00:00:00.000', timeZone);
  const endOfDay = getUtcDateForLocalTime(todayYmd, '23:59:59.999', timeZone);

  return {
    startDateIso: startOfDay.toISOString(),
    endDateIso: endOfDay.toISOString(),
    todayYmd,
  };
}

/**
 * Check if a date falls within today in the given timezone.
 */
export function isOrderFromToday(
  createdAt: string | Date,
  timeZone = DEFAULT_STORE_TIMEZONE,
  targetTodayYmd?: string,
): boolean {
  try {
    const d = typeof createdAt === 'string' ? new Date(createdAt) : createdAt;
    if (isNaN(d.getTime())) return false;

    const orderYmd = getLocalDateKey(timeZone, d);
    const expectedYmd = targetTodayYmd || getLocalDateKey(timeZone);

    return orderYmd === expectedYmd;
  } catch {
    return false;
  }
}

/**
 * Formats order creation time as HH:mm in the store's timezone.
 */
export function formatOrderTime(
  createdAt: string | Date,
  timeZone = DEFAULT_STORE_TIMEZONE,
): string {
  try {
    const d = typeof createdAt === 'string' ? new Date(createdAt) : createdAt;
    if (isNaN(d.getTime())) return '--:--';

    return new Intl.DateTimeFormat('pt-BR', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(d);
  } catch {
    return '--:--';
  }
}
