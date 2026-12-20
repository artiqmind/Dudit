import { getDateComponents, getDefaultTimezone } from "@/lib/date"

export type OpeningHoursDay = {
  enabled: boolean
  from: string
  to: string
}

export type OpeningHoursData = {
  [day in string]?: OpeningHoursDay
}

const DAYS_OF_WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
const DEFAULT_DAY_SCHEDULE: OpeningHoursDay = { enabled: false, from: "09:00", to: "18:00" }
export const DEFAULT_OPENING_HOURS: OpeningHoursData = {
  monday: { enabled: true, from: "09:00", to: "18:00" },
  tuesday: { enabled: true, from: "09:00", to: "18:00" },
  wednesday: { enabled: true, from: "09:00", to: "18:00" },
  thursday: { enabled: true, from: "09:00", to: "18:00" },
  friday: { enabled: true, from: "09:00", to: "18:00" },
  saturday: { enabled: false, from: "09:00", to: "13:00" },
  sunday: { enabled: false, from: "09:00", to: "13:00" },
}
const DAY_NAMES: Record<string, string> = {
  sunday: "domingo",
  monday: "segunda-feira",
  tuesday: "terça-feira",
  wednesday: "quarta-feira",
  thursday: "quinta-feira",
  friday: "sexta-feira",
  saturday: "sábado",
}

const DAY_ALIASES: Record<string, string> = {
  sunday: "sunday",
  sun: "sunday",
  domingo: "sunday",
  dom: "sunday",
  monday: "monday",
  mon: "monday",
  segunda: "monday",
  "segunda-feira": "monday",
  seg: "monday",
  tuesday: "tuesday",
  tue: "tuesday",
  tues: "tuesday",
  terca: "tuesday",
  "terca-feira": "tuesday",
  ter: "tuesday",
  wednesday: "wednesday",
  wed: "wednesday",
  quarta: "wednesday",
  "quarta-feira": "wednesday",
  qua: "wednesday",
  thursday: "thursday",
  thu: "thursday",
  thur: "thursday",
  thurs: "thursday",
  quinta: "thursday",
  "quinta-feira": "thursday",
  qui: "thursday",
  friday: "friday",
  fri: "friday",
  sexta: "friday",
  "sexta-feira": "friday",
  sex: "friday",
  saturday: "saturday",
  sat: "saturday",
  sabado: "saturday",
  sab: "saturday",
}

function isValidTimeString(value: unknown): value is string {
  if (typeof value !== "string") return false
  return /^\d{2}:\d{2}$/.test(value)
}

function normalizeDayKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const normalized = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_\s]+/g, "-")
  return DAY_ALIASES[normalized] || null
}

function pickBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined
}

function pickTime(...candidates: unknown[]): string | null {
  for (const candidate of candidates) {
    if (isValidTimeString(candidate)) return candidate
  }
  return null
}

function buildDaySchedule(
  incoming: any,
  fallback: OpeningHoursDay,
): OpeningHoursDay {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
    return { ...fallback }
  }

  const enabled =
    pickBoolean(incoming.enabled) ??
    pickBoolean(incoming.isOpen) ??
    pickBoolean(incoming.is_open) ??
    fallback.enabled

  const from =
    pickTime(
      incoming.from,
      incoming.open,
      incoming.start,
      incoming.startTime,
      incoming.start_time,
    ) ?? fallback.from

  const to =
    pickTime(
      incoming.to,
      incoming.close,
      incoming.end,
      incoming.endTime,
      incoming.end_time,
    ) ?? fallback.to

  return { enabled, from, to }
}

/**
 * Extrai apenas os dias efetivamente informados, aceitando tanto o formato
 * atual (`{ monday: { enabled, from, to } }`) quanto o formato legado
 * (`[{ day: "Monday", isOpen, from, to }]`) e variações de capitalização.
 */
function extractDaySchedules(input: unknown): Record<string, OpeningHoursDay> {
  const result: Record<string, OpeningHoursDay> = {}
  if (!input || typeof input !== "object") return result

  const addEntry = (rawDay: unknown, value: any) => {
    const dayKey = normalizeDayKey(rawDay)
    if (!dayKey) return
    if (!value || typeof value !== "object" || Array.isArray(value)) return
    const fallback = DEFAULT_OPENING_HOURS[dayKey] || DEFAULT_DAY_SCHEDULE
    result[dayKey] = buildDaySchedule(value, fallback)
  }

  if (Array.isArray(input)) {
    for (const entry of input) {
      if (!entry || typeof entry !== "object") continue
      addEntry(
        entry.day ?? entry.dayOfWeek ?? entry.day_of_week ?? entry.weekday ?? entry.key,
        entry,
      )
    }
    return result
  }

  const source = input as Record<string, any>

  if (Array.isArray(source.days)) {
    for (const entry of source.days) {
      if (!entry || typeof entry !== "object") continue
      addEntry(
        entry.day ?? entry.dayOfWeek ?? entry.day_of_week ?? entry.weekday ?? entry.key,
        entry,
      )
    }
  }

  for (const [rawKey, value] of Object.entries(source)) {
    if (rawKey === "days") continue
    addEntry(rawKey, value)
  }

  return result
}

export function getDefaultOpeningHours(): OpeningHoursData {
  const defaults: OpeningHoursData = {}
  for (const day of DAYS_OF_WEEK) {
    const fallback = DEFAULT_OPENING_HOURS[day] || DEFAULT_DAY_SCHEDULE
    defaults[day] = { ...fallback }
  }
  return defaults
}

export function normalizeOpeningHours(input: unknown): OpeningHoursData {
  const extracted = extractDaySchedules(input)
  const normalized: OpeningHoursData = {}

  for (const day of DAYS_OF_WEEK) {
    const fallback = DEFAULT_OPENING_HOURS[day] || DEFAULT_DAY_SCHEDULE
    normalized[day] = extracted[day] ? { ...extracted[day] } : { ...fallback }
  }

  return normalized
}

export function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr || !timeStr.includes(':')) return -1;
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return -1;
  return h * 60 + m;
}

/**
 * Verifica se uma loja está aberta no momento.
 * Retorna true se não houver horários configurados (considera aberto).
 * Retorna true se o momento atual estiver dentro do intervalo de funcionamento hoje (ou da virada de ontem).
 */
export function isStoreOpen(
  openingHours: OpeningHoursData | null | undefined,
  nowDate: Date = new Date(),
  tz?: string
): boolean {
  if (!openingHours || typeof openingHours !== "object") {
    return true
  }

  const schedules = extractDaySchedules(openingHours)
  const hasAnySchedule = Object.values(schedules).some(
    (daySchedule) => daySchedule?.enabled && daySchedule.from && daySchedule.to
  )
  if (!hasAnySchedule) {
    return true
  }

  const resolvedTz = tz || getDefaultTimezone()
  const { dayOfWeek: currentDayIndex, hour, minute } = getDateComponents(nowDate, resolvedTz)
  const currentMinutes = hour * 60 + minute

  // 1. Verifica horário de hoje
  const todayKey = DAYS_OF_WEEK[currentDayIndex]
  const todaySchedule = schedules[todayKey]

  if (todaySchedule?.enabled && todaySchedule.from && todaySchedule.to) {
    const fromMins = parseTimeToMinutes(todaySchedule.from)
    const toMins = parseTimeToMinutes(todaySchedule.to)

    if (fromMins >= 0 && toMins >= 0) {
      if (toMins <= fromMins) {
        // Horário cruza a meia-noite (ex: 18:00 às 02:00)
        if (currentMinutes >= fromMins) {
          return true
        }
      } else {
        // Horário dentro do mesmo dia (ex: 09:00 às 18:00)
        if (currentMinutes >= fromMins && currentMinutes < toMins) {
          return true
        }
      }
    }
  }

  // 2. Verifica se ontem tinha horário que cruzava a meia-noite até hoje
  const yesterdayDayIndex = (currentDayIndex + 6) % 7
  const yesterdayKey = DAYS_OF_WEEK[yesterdayDayIndex]
  const yesterdaySchedule = schedules[yesterdayKey]

  if (yesterdaySchedule?.enabled && yesterdaySchedule.from && yesterdaySchedule.to) {
    const yFrom = parseTimeToMinutes(yesterdaySchedule.from)
    const yTo = parseTimeToMinutes(yesterdaySchedule.to)

    if (yFrom >= 0 && yTo >= 0 && yTo <= yFrom) {
      if (currentMinutes < yTo) {
        return true
      }
    }
  }

  return false
}

/**
 * Resolve o status de horário de funcionamento de uma loja
 */
export function getOpeningStatus(
  openingHours: OpeningHoursData | null | undefined,
  nowDate: Date = new Date(),
  tz?: string,
): string {
  if (!openingHours || typeof openingHours !== "object") {
    return "Informações de horário não disponíveis";
  }

  const schedules = extractDaySchedules(openingHours)
  const hasAnySchedule = Object.values(schedules).some(
    (daySchedule) => daySchedule?.enabled && daySchedule.from && daySchedule.to
  )
  if (!hasAnySchedule) {
    return "Informações de horário não disponíveis";
  }

  const resolvedTz = tz || getDefaultTimezone()
  const { dayOfWeek: currentDayIndex, hour, minute } = getDateComponents(nowDate, resolvedTz)
  const currentMinutes = hour * 60 + minute

  // 1. Verifica se está aberto pela virada de ontem
  const yesterdayDayIndex = (currentDayIndex + 6) % 7
  const yesterdayKey = DAYS_OF_WEEK[yesterdayDayIndex]
  const yesterdaySchedule = schedules[yesterdayKey]
  if (yesterdaySchedule?.enabled && yesterdaySchedule.from && yesterdaySchedule.to) {
    const yFrom = parseTimeToMinutes(yesterdaySchedule.from)
    const yTo = parseTimeToMinutes(yesterdaySchedule.to)
    if (yFrom >= 0 && yTo >= 0 && yTo <= yFrom && currentMinutes < yTo) {
      return `Aberto até ${yesterdaySchedule.to}`
    }
  }

  // 2. Verifica horários válidos hoje
  const todayKey = DAYS_OF_WEEK[currentDayIndex];
  const todaySchedule = schedules[todayKey];

  if (todaySchedule?.enabled && todaySchedule.from && todaySchedule.to) {
    const fromMins = parseTimeToMinutes(todaySchedule.from);
    let toMins = parseTimeToMinutes(todaySchedule.to);

    // Se a loja fecha no dia seguinte de madrugada (ex: 18:00 - 02:00)
    if (toMins <= fromMins) toMins += 24 * 60;

    if (currentMinutes >= fromMins && currentMinutes < toMins) {
      // Estamos ABERTO
      const closeTime = todaySchedule.to;
      return `Aberto até ${closeTime}`;
    }

    if (currentMinutes < fromMins) {
      // Estamos FECHADO, mas o usuário visualizou antes de abrir HOJE
      return `Fechado - Abre às ${todaySchedule.from}`;
    }
  }

  // Estamos FECHADO para hoje, busca o próximo dia que estará aberto
  for (let i = 1; i <= 7; i++) {
    const nextDayIndex = (currentDayIndex + i) % 7;
    const nextDayKey = DAYS_OF_WEEK[nextDayIndex];
    const nextSchedule = schedules[nextDayKey];

    if (nextSchedule?.enabled && nextSchedule.from && nextSchedule.to) {
      if (i === 1) {
        return `Fechado - Abre amanhã às ${nextSchedule.from}`;
      } else {
        return `Fechado - Abre ${DAY_NAMES[nextDayKey]} às ${nextSchedule.from}`;
      }
    }
  }

  return "Temporariamente fechado";
}

export type OpenNowStatus = "open" | "closing_soon" | "closed"

/**
 * Status curto de abertura para exibição inline (ex: "Aberto agora", "Abre às 14:00")
 * Cores correspondentes: open=verde, closing_soon=amarelo, closed=vermelho
 */
export function getOpenNowStatus(
  openingHours: OpeningHoursData | null | undefined,
  nowDate: Date = new Date(),
  tz?: string,
): { label: string; status: OpenNowStatus } | null {
  if (!openingHours || typeof openingHours !== "object") {
    return null
  }

  const schedules = extractDaySchedules(openingHours)
  const hasAnySchedule = Object.values(schedules).some(
    (daySchedule) => daySchedule?.enabled && daySchedule.from && daySchedule.to
  )
  if (!hasAnySchedule) {
    return null
  }

  const resolvedTz = tz || getDefaultTimezone()
  const { dayOfWeek: currentDayIndex, hour, minute } = getDateComponents(nowDate, resolvedTz)
  const currentMinutes = hour * 60 + minute

  // Ainda aberto pela virada de ontem (ex: 18:00 - 02:00)
  const yesterdayDayIndex = (currentDayIndex + 6) % 7
  const yesterdayKey = DAYS_OF_WEEK[yesterdayDayIndex]
  const yesterdaySchedule = schedules[yesterdayKey]
  if (yesterdaySchedule?.enabled && yesterdaySchedule.from && yesterdaySchedule.to) {
    const yFrom = parseTimeToMinutes(yesterdaySchedule.from)
    const yTo = parseTimeToMinutes(yesterdaySchedule.to)
    if (yFrom >= 0 && yTo >= 0 && yTo <= yFrom && currentMinutes < yTo) {
      return yTo - currentMinutes <= 60
        ? { label: `Fecha às ${yesterdaySchedule.to}`, status: "closing_soon" }
        : { label: "Aberto agora", status: "open" }
    }
  }

  const todayKey = DAYS_OF_WEEK[currentDayIndex]
  const todaySchedule = schedules[todayKey]
  if (todaySchedule?.enabled && todaySchedule.from && todaySchedule.to) {
    const fromMins = parseTimeToMinutes(todaySchedule.from)
    let toMins = parseTimeToMinutes(todaySchedule.to)

    if (fromMins >= 0 && toMins >= 0) {
      if (toMins <= fromMins) toMins += 24 * 60

      if (currentMinutes >= fromMins && currentMinutes < toMins) {
        return toMins - currentMinutes <= 60
          ? { label: `Fecha às ${todaySchedule.to}`, status: "closing_soon" }
          : { label: "Aberto agora", status: "open" }
      }

      if (currentMinutes < fromMins) {
        return { label: `Abre às ${todaySchedule.from}`, status: "closed" }
      }
    }
  }

  // Fechado agora, busca o próximo dia de funcionamento
  for (let i = 1; i <= 7; i++) {
    const nextDayIndex = (currentDayIndex + i) % 7
    const nextDayKey = DAYS_OF_WEEK[nextDayIndex]
    const nextSchedule = schedules[nextDayKey]

    if (nextSchedule?.enabled && nextSchedule.from && nextSchedule.to) {
      return i === 1
        ? { label: `Abre amanhã às ${nextSchedule.from}`, status: "closed" }
        : { label: `Abre ${DAY_NAMES[nextDayKey]} às ${nextSchedule.from}`, status: "closed" }
    }
  }

  return { label: "Temporariamente fechado", status: "closed" }
}
