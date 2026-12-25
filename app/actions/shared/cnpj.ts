"use server"

import { requireUser } from "@/lib/auth/authorization"
import { safeFetch } from "@/lib/security/ssrf-guard"

interface CNPjAResponse {
  taxId: string
  alias?: string
  founded?: string
  head?: boolean
  statusDate?: string
  status?: {
    id: number
    text: string
  }
  company: {
    id: number
    name: string
    equity: number
    nature: {
      id: number
      text: string
    }
    size: {
      id: number
      acronym: string
      text: string
    }
    simples?: {
      optant: boolean
      since: string | null
    }
    simei?: {
      optant: boolean
      since: string | null
    }
    members: Array<any>
  }
  address: {
    municipality: number
    street: string
    number: string
    details?: string
    district: string
    city: string
    state: string
    zip: string
    country: {
      id: number
      name: string
    }
  }
  phones?: Array<{
    type: string
    area: string
    number: string
  }>
  emails?: Array<{
    ownership: string
    address: string
    domain: string
  }>
  mainActivity: {
    id: number
    text: string
  }
  sideActivities?: Array<{
    id: number
    text: string
  }>
  registrations?: Array<{
    number: string
    state: string
    enabled: boolean
    statusDate: string
    status: {
      id: number
      text: string
    }
    type: {
      id: number
      text: string
    }
  }>
  suframa?: Array<{
    number: string
    since: string
    approved: boolean
    approvalDate: string
    status: {
      id: number
      text: string
    }
  }>
}

function mapCnpjaActionData(data: CNPjAResponse) {
  const normalStateReg = data.registrations?.find((r) => r.type.id === 1 && r.enabled)
  const anyStateReg = data.registrations?.find((r) => r.enabled)
  const stateReg = normalStateReg || anyStateReg

  const landlinePhone = data.phones?.find((p) => p.type === "LANDLINE")
  const anyPhone = data.phones?.[0]
  const phone = landlinePhone || anyPhone

  const corporateEmail = data.emails?.find((e) => e.ownership === "CORPORATE")
  const anyEmail = data.emails?.[0]
  const email = corporateEmail || anyEmail

  let regimeTributario = "Não definido"
  let simplesOptante = false
  let simeiOptante = false
  if (data.company.simei?.optant) {
    regimeTributario = "MEI"
    simeiOptante = true
  } else if (data.company.simples?.optant) {
    regimeTributario = "Simples nacional"
    simplesOptante = true
  } else if (data.company.size?.acronym === "DEMAIS") {
    regimeTributario = "Regime normal"
  }

  const suframaNumber = data.suframa?.find((s) => s.approved && s.status.id === 1)?.number || ""

  return {
    razao_social: data.company.name,
    nome_fantasia: data.alias || data.company.name,
    inscricao_estadual: stateReg?.number || "",
    inscricao_municipal: "",
    suframa: suframaNumber,
    tributacao_regime: regimeTributario,
    simples_optante: simplesOptante,
    simei_optante: simeiOptante,
    natureza_juridica: data.company.nature?.text || "",
    porte: data.company.size?.text || "",
    capital_social: data.company.equity || 0,
    data_abertura: data.founded || "",
    situacao: data.status?.text || "",
    atividade_principal: data.mainActivity?.text || "",
    atividades_secundarias: data.sideActivities?.map((a) => a.text).join(", ") || "",
    logradouro: data.address?.street || "",
    numero: data.address?.number || "",
    complemento: data.address?.details || "",
    bairro: data.address?.district || "",
    municipio: data.address?.city || "",
    uf: data.address?.state || "",
    cep: (data.address?.zip || "").replace(/\D/g, ""),
    codigo_municipio: data.address?.municipality?.toString() || "",
    telefone: phone ? `${phone.area}${phone.number}` : "",
    telefone_ddd: phone?.area || "",
    telefone_numero: phone?.number || "",
    email: email?.address || "",
    inscricoes_estaduais:
      data.registrations
        ?.filter((r) => r.enabled)
        .map((r) => ({
          numero: r.number,
          estado: r.state,
          tipo: r.type.text,
          ativo: r.enabled,
        })) || [],
  }
}

function mapBrasilApiActionData(bData: any) {
  const rawPhone = String(bData.ddd_telefone_1 || bData.ddd_telefone_2 || "").replace(/\D/g, "")
  const telefoneDdd = rawPhone.length >= 10 ? rawPhone.slice(0, 2) : ""
  const telefoneNumero = rawPhone.length >= 10 ? rawPhone.slice(2) : rawPhone

  const simeiOptante = Boolean(bData.opcao_pelo_mei)
  const simplesOptante = Boolean(bData.opcao_pelo_simples)
  let regimeTributario = "Não definido"
  if (simeiOptante) {
    regimeTributario = "MEI"
  } else if (simplesOptante) {
    regimeTributario = "Simples nacional"
  } else if (String(bData.porte || "").toUpperCase().includes("DEMAIS")) {
    regimeTributario = "Regime normal"
  }

  const activeRegistrations = Array.isArray(bData.inscricoes_estaduais)
    ? bData.inscricoes_estaduais.filter((r: any) => r?.ativo)
    : []
  const primaryReg = activeRegistrations[0] || bData.inscricoes_estaduais?.[0]

  return {
    razao_social: bData.razao_social || "",
    nome_fantasia: bData.nome_fantasia || bData.razao_social || "",
    inscricao_estadual: primaryReg?.inscricao_estadual != null ? String(primaryReg.inscricao_estadual) : "",
    inscricao_municipal: "",
    suframa: "",
    tributacao_regime: regimeTributario,
    simples_optante: simplesOptante,
    simei_optante: simeiOptante,
    natureza_juridica: bData.natureza_juridica || "",
    porte: bData.porte || "",
    capital_social: Number(bData.capital_social || 0),
    data_abertura: bData.data_inicio_atividade ? String(bData.data_inicio_atividade).slice(0, 10) : "",
    situacao: bData.descricao_situacao_cadastral || "",
    atividade_principal: bData.cnae_fiscal_descricao || "",
    atividades_secundarias: Array.isArray(bData.cnaes_secundarios)
      ? bData.cnaes_secundarios.map((a: any) => a?.descricao).filter(Boolean).join(", ")
      : "",
    logradouro: bData.logradouro || "",
    numero: bData.numero || "",
    complemento: bData.complemento || "",
    bairro: bData.bairro || "",
    municipio: bData.municipio || "",
    uf: bData.uf || "",
    cep: String(bData.cep || "").replace(/\D/g, ""),
    codigo_municipio: bData.codigo_municipio ? String(bData.codigo_municipio) : "",
    telefone: rawPhone,
    telefone_ddd: telefoneDdd,
    telefone_numero: telefoneNumero,
    email: bData.email || "",
    inscricoes_estaduais: activeRegistrations.map((r: any) => ({
      numero: String(r.inscricao_estadual || ""),
      estado: String(r.estado || bData.uf || ""),
      tipo: "IE",
      ativo: true,
    })),
  }
}

export async function fetchCNPJDataAction(cnpj: string) {
  // REQUIRE AUTHENTICATION
  await requireUser()

  const cleanCNPJ = cnpj.replace(/\D/g, "")

  if (cleanCNPJ.length !== 14) {
    return { error: "CNPJ deve ter 14 dígitos" }
  }

  const cnpjaCtrl = new AbortController()
  const brasilCtrl = new AbortController()
  let notFoundSeen = false

  let brasilStarted = false
  let triggerBrasil: (() => void) | null = null
  const brasilGate = new Promise<void>((resolve) => {
    triggerBrasil = resolve
  })
  const startBrasilNow = () => {
    if (!brasilStarted) {
      brasilStarted = true
      triggerBrasil?.()
    }
  }

  const hedgeTimer = setTimeout(startBrasilNow, 1_200)

  const cnpjaPromise = (async () => {
    const response = await safeFetch(`https://open.cnpja.com/office/${cleanCNPJ}`, {
      headers: { Accept: "application/json" },
      timeoutMs: 5_000,
      maxResponseBytes: 1 * 1024 * 1024,
      maxRedirects: 2,
      skipDnsCheck: true,
      signal: cnpjaCtrl.signal,
    })
    if (response.status === 404) {
      notFoundSeen = true
      startBrasilNow()
      throw new Error("not_found")
    }
    if (!response.ok) {
      startBrasilNow()
      throw new Error(`http_${response.status}`)
    }
    const data: CNPjAResponse = await response.json()
    if (!data?.company?.name) {
      startBrasilNow()
      throw new Error("invalid")
    }
    return mapCnpjaActionData(data)
  })().catch((err) => {
    startBrasilNow()
    throw err
  })

  const brasilPromise = brasilGate.then(async () => {
    if (brasilCtrl.signal.aborted) throw new Error("aborted")
    const response = await safeFetch(`https://brasilapi.com.br/api/cnpj/v1/${cleanCNPJ}`, {
      headers: { Accept: "application/json" },
      timeoutMs: 5_000,
      maxResponseBytes: 1 * 1024 * 1024,
      maxRedirects: 2,
      skipDnsCheck: true,
      signal: brasilCtrl.signal,
    })
    if (response.status === 404) {
      notFoundSeen = true
      throw new Error("not_found")
    }
    if (!response.ok) {
      throw new Error(`http_${response.status}`)
    }
    const bData = await response.json()
    if (!bData?.razao_social) {
      throw new Error("invalid")
    }
    return mapBrasilApiActionData(bData)
  })

  try {
    const data = await Promise.any([cnpjaPromise, brasilPromise])
    clearTimeout(hedgeTimer)
    cnpjaCtrl.abort()
    brasilCtrl.abort()
    return { success: true, data }
  } catch {
    clearTimeout(hedgeTimer)
    cnpjaCtrl.abort()
    brasilCtrl.abort()
    return {
      error: notFoundSeen
        ? "CNPJ não encontrado. Verifique o número digitado."
        : "Erro ao conectar com a API de CNPJ. Tente novamente ou preencha manualmente.",
    }
  }
}
