import { type NextRequest, NextResponse } from "next/server"
import { safeFetch } from "@/lib/security/ssrf-guard"
import { geocodeAddress } from "@/lib/services/location.service"

const STREET_TYPE_PREFIXES = /^(r\.|rua|av\.|avenida|tv\.|travessa|al\.|alameda|rod\.|rodovia|estrada|estr\.|praca|praça|pc\.|pç\.|largo|lg\.|quadra|qd\.|bloco|bl\.|setor|st\.|vila|vl\.|parque|pq\.|jardim|jd\.)$/i

function cleanAddressLogradouro(rawLogradouro: string) {
  let cleanLogradouro = (rawLogradouro || "").trim()
  let parsedNumber = ""

  if (!cleanLogradouro) return { cleanLogradouro: "", parsedNumber: "" }

  // 1. Remove standard Correios range or side descriptors from logradouro (e.g., ' - de 100 a 200', ' - lado ímpar', ' - até...')
  const rangeMatch = cleanLogradouro.match(/^(.+?)\s*-\s*(?:de\s+\d+|até\s+\d+|lado\s+(?:par|ímpar)|unidade).*$/i)
  if (rangeMatch) {
    cleanLogradouro = rangeMatch[1].trim()
  }

  // 2. Comma with number/sn after it: e.g. 'Praça da Sé, 108' or 'Av Paulista, 1000 - Sala 1' or 'Praça da Sé, nº 108'
  const commaMatch = cleanLogradouro.match(/^(.+?),\s*(?:n[º°.]*|no\.?|num(?:ero)?\.?)?\s*(\d+[a-zA-Z]?|s\/n)\b/i)
  if (commaMatch) {
    const streetPart = commaMatch[1].trim()
    const numPart = commaMatch[2].trim()
    if (!STREET_TYPE_PREFIXES.test(streetPart)) {
      return {
        cleanLogradouro: streetPart,
        parsedNumber: numPart,
      }
    }
  }

  // 3. Explicit prefix like ' nº 108', ' n° 108', ' num 108', ' no. 108'
  const numPrefixMatch = cleanLogradouro.match(/^(.+?)\s+(?:n[º°.]+|no\.|num(?:ero)?\.?)\s*(\d+[a-zA-Z]?|s\/n)\b/i)
  if (numPrefixMatch) {
    const streetPart = numPrefixMatch[1].trim()
    const numPart = numPrefixMatch[2].trim()
    if (!STREET_TYPE_PREFIXES.test(streetPart)) {
      return {
        cleanLogradouro: streetPart,
        parsedNumber: numPart,
      }
    }
  }

  // 4. Number at the end of the logradouro: e.g. 'Praça da Sé 108' or 'Rua 25 de Março 100' or 'Praça da Sé 108 - Bloco B'
  const endNumMatch = cleanLogradouro.match(/^(.+?)\s+(\d+[a-zA-Z]?|s\/n)(?:\s*-\s*.*)?$/i)
  if (endNumMatch) {
    const streetPart = endNumMatch[1].trim()
    const numPart = endNumMatch[2].trim()
    if (!STREET_TYPE_PREFIXES.test(streetPart)) {
      return {
        cleanLogradouro: streetPart,
        parsedNumber: numPart,
      }
    }
  }

  return { cleanLogradouro, parsedNumber }
}

const COMMON_FETCH_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Dudit/1.0",
  "Accept": "application/json",
}

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=43200",
}

interface CepMappedData {
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  localidade: string
  uf: string
  ibge: string
  latitude: number | null
  longitude: number | null
}

type ProviderResult =
  | { kind: "ok"; data: CepMappedData; provider: "viacep" | "awesome" | "brasilapi" }
  | { kind: "not_found" }
  | { kind: "error" }

function parseCoords(rawLat: unknown, rawLng: unknown): { lat: number; lng: number } | null {
  if (rawLat == null || rawLng == null || rawLat === "" || rawLng === "") return null
  const lat = Number(rawLat)
  const lng = Number(rawLng)
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return { lat, lng }
  }
  return null
}

async function fetchViaCep(cep: string, formattedCep: string, signal: AbortSignal): Promise<ProviderResult> {
  try {
    const res = await safeFetch(`https://viacep.com.br/ws/${cep}/json/`, {
      headers: COMMON_FETCH_HEADERS,
      timeoutMs: 3_500,
      maxResponseBytes: 256 * 1024,
      maxRedirects: 2,
      skipDnsCheck: true,
      signal,
    })
    if (res.status === 404) return { kind: "not_found" }
    if (!res.ok) return { kind: "error" }
    const data = await res.json()
    if (!data || data.erro) return { kind: "not_found" }

    let { cleanLogradouro, parsedNumber } = cleanAddressLogradouro(data.logradouro || "")
    let cleanComplemento = data.complemento || ""

    if (!parsedNumber && cleanComplemento) {
      const compMatch = cleanComplemento.trim().match(/^(?:(?:n[º°.]*|no\.?|num(?:ero)?\.?)\s*)?(\d+[a-zA-Z]?|s\/n)$/i)
      if (compMatch) {
        parsedNumber = compMatch[1].trim()
        cleanComplemento = ""
      }
    }

    return {
      kind: "ok",
      provider: "viacep",
      data: {
        cep: data.cep || formattedCep,
        logradouro: cleanLogradouro,
        numero: parsedNumber,
        complemento: cleanComplemento,
        bairro: data.bairro || "",
        localidade: data.localidade || "",
        uf: data.uf || "",
        ibge: data.ibge || "",
        latitude: null,
        longitude: null,
      },
    }
  } catch {
    return { kind: "error" }
  }
}

async function fetchAwesomeApi(cep: string, formattedCep: string, signal: AbortSignal): Promise<ProviderResult> {
  try {
    const res = await safeFetch(`https://cep.awesomeapi.com.br/json/${cep}`, {
      headers: COMMON_FETCH_HEADERS,
      timeoutMs: 3_000,
      maxResponseBytes: 256 * 1024,
      maxRedirects: 2,
      skipDnsCheck: true,
      signal,
    })
    if (res.status === 404) return { kind: "not_found" }
    if (!res.ok) return { kind: "error" }
    const data = await res.json()
    if (!data || (!data.city && !data.state)) return { kind: "error" }

    const { cleanLogradouro, parsedNumber } = cleanAddressLogradouro(data.address || data.address_name || "")
    const coords = parseCoords(data.lat, data.lng)

    return {
      kind: "ok",
      provider: "awesome",
      data: {
        cep: formattedCep,
        logradouro: cleanLogradouro,
        numero: parsedNumber,
        complemento: "",
        bairro: data.district || "",
        localidade: data.city || "",
        uf: data.state || "",
        ibge: data.city_ibge || "",
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      },
    }
  } catch {
    return { kind: "error" }
  }
}

async function fetchBrasilApi(cep: string, formattedCep: string, signal: AbortSignal): Promise<ProviderResult> {
  try {
    const res = await safeFetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, {
      headers: COMMON_FETCH_HEADERS,
      timeoutMs: 4_000,
      maxResponseBytes: 256 * 1024,
      maxRedirects: 2,
      skipDnsCheck: true,
      signal,
    })
    if (res.status === 404) return { kind: "not_found" }
    if (!res.ok) return { kind: "error" }
    const data = await res.json()
    if (!data || (!data.city && !data.state)) return { kind: "error" }

    const { cleanLogradouro, parsedNumber } = cleanAddressLogradouro(data.street || "")
    const coords = parseCoords(
      data.location?.coordinates?.latitude,
      data.location?.coordinates?.longitude,
    )

    return {
      kind: "ok",
      provider: "brasilapi",
      data: {
        cep: formattedCep,
        logradouro: cleanLogradouro,
        numero: parsedNumber,
        complemento: "",
        bairro: data.neighborhood || "",
        localidade: data.city || "",
        uf: data.state || "",
        ibge: "",
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      },
    }
  } catch {
    return { kind: "error" }
  }
}

function withSoftTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms)
    promise.then(
      (val) => {
        clearTimeout(timer)
        resolve(val)
      },
      () => {
        clearTimeout(timer)
        resolve(null)
      },
    )
  })
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const cep = searchParams.get("cep")?.replace(/\D/g, "")
  const wantsGeocode = searchParams.get("geocode") === "1" || searchParams.get("geocode") === "true"

  if (!cep || cep.length !== 8) {
    return NextResponse.json({ error: "CEP inválido" }, { status: 400 })
  }

  const formattedCep = `${cep.slice(0, 5)}-${cep.slice(5)}`

  const viaCepCtrl = new AbortController()
  const awesomeCtrl = new AbortController()
  const brasilCtrl = new AbortController()

  let notFoundSeen = false
  let brasilStarted = false
  let resolveBrasilTrigger: (() => void) | null = null
  const brasilTriggerPromise = new Promise<void>((resolve) => {
    resolveBrasilTrigger = resolve
  })
  const startBrasilNow = () => {
    if (!brasilStarted) {
      brasilStarted = true
      resolveBrasilTrigger?.()
    }
  }

  // Hedge: se nem ViaCEP nem AwesomeAPI responderem em 500ms, dispara BrasilAPI v2 em paralelo.
  const hedgeTimer = setTimeout(startBrasilNow, 500)

  const viaCepRaw = fetchViaCep(cep, formattedCep, viaCepCtrl.signal)
  const awesomeRaw = fetchAwesomeApi(cep, formattedCep, awesomeCtrl.signal)
  const brasilRaw: Promise<ProviderResult> = brasilTriggerPromise.then(() => {
    if (brasilCtrl.signal.aborted) return { kind: "error" as const }
    return fetchBrasilApi(cep, formattedCep, brasilCtrl.signal)
  })

  // Se ViaCEP e AwesomeAPI falharem antes dos 500ms, dispara BrasilAPI imediatamente.
  let primaryDone = 0
  const onPrimaryFail = () => {
    primaryDone++
    if (primaryDone >= 2) startBrasilNow()
  }

  const toWinningPromise = (p: Promise<ProviderResult>, isPrimary: boolean) =>
    p.then((res) => {
      if (res.kind === "ok") return res
      if (res.kind === "not_found") notFoundSeen = true
      if (isPrimary) onPrimaryFail()
      return Promise.reject(res.kind)
    })

  try {
    // Corrida real: quem responder primeiro com endereço válido ganha (não espera o mais lento).
    const winner = await Promise.any([
      toWinningPromise(awesomeRaw, true),
      toWinningPromise(viaCepRaw, true),
      toWinningPromise(brasilRaw, false),
    ])

    clearTimeout(hedgeTimer)

    const mappedData: CepMappedData = { ...winner.data }

    // Se o vencedor já trouxe lat/lng (AwesomeAPI ou BrasilAPI), aborta o resto e devolve na hora.
    if (mappedData.latitude != null && mappedData.longitude != null) {
      viaCepCtrl.abort()
      awesomeCtrl.abort()
      brasilCtrl.abort()
      return NextResponse.json(mappedData, { headers: CACHE_HEADERS })
    }

    // Vencedor sem lat/lng (ex.: ViaCEP respondeu primeiro):
    // - Sem ?geocode=1 (formulários comuns): aguarda no máximo 120ms caso AwesomeAPI já esteja chegando com lat/lng, e nunca bloqueia no Nominatim.
    // - Com ?geocode=1 (cálculo de frete/raio): aguarda até 1200ms pela AwesomeAPI/BrasilAPI e só cai no Nominatim se ambas falharem.
    const coordGraceMs = wantsGeocode ? 1_200 : 120
    const awesomeCandidate = await withSoftTimeout(awesomeRaw, coordGraceMs)
    if (awesomeCandidate?.kind === "ok" && awesomeCandidate.data.latitude != null && awesomeCandidate.data.longitude != null) {
      mappedData.latitude = awesomeCandidate.data.latitude
      mappedData.longitude = awesomeCandidate.data.longitude
    }

    viaCepCtrl.abort()
    awesomeCtrl.abort()

    if (wantsGeocode && (mappedData.latitude == null || mappedData.longitude == null)) {
      if (!brasilStarted) startBrasilNow()
      const brasilCandidate = await withSoftTimeout(brasilRaw, 1_200)
      if (brasilCandidate?.kind === "ok" && brasilCandidate.data.latitude != null && brasilCandidate.data.longitude != null) {
        mappedData.latitude = brasilCandidate.data.latitude
        mappedData.longitude = brasilCandidate.data.longitude
      }
    }

    brasilCtrl.abort()

    if (wantsGeocode && (mappedData.latitude == null || mappedData.longitude == null)) {
      const addressParts = [
        mappedData.logradouro,
        mappedData.bairro,
        mappedData.localidade,
        mappedData.uf,
        cep,
        "Brasil",
      ].filter(Boolean)

      if (addressParts.length > 0) {
        try {
          const coords = await geocodeAddress(addressParts.join(", "), { skipCepApi: true })
          if (coords) {
            mappedData.latitude = coords.lat
            mappedData.longitude = coords.lng
          }
        } catch (geocodeErr) {
          console.warn(`[API CEP] Falha na geocodificação do CEP ${cep}:`, geocodeErr)
        }
      }
    }

    return NextResponse.json(mappedData, { headers: CACHE_HEADERS })
  } catch {
    clearTimeout(hedgeTimer)
    viaCepCtrl.abort()
    awesomeCtrl.abort()
    brasilCtrl.abort()

    if (notFoundSeen) {
      return NextResponse.json({ error: "CEP não encontrado" }, { status: 404 })
    }
    return NextResponse.json({ error: "Erro interno ao buscar CEP" }, { status: 500 })
  }
}
