import { sid } from "./config.mjs"
import { upsert } from "./db.mjs"
import { BUYERS } from "./config.mjs"

const ADDRESSES = {
  adrian: [
    { zip_code: "13010-100", street: "Rua Barão de Jaguara", number: "800", complement: "Sala 4", neighborhood: "Centro", city: "Campinas", state: "SP" },
    { zip_code: "40020-000", street: "Rua Chile", number: "10", complement: null, neighborhood: "Centro", city: "Salvador", state: "BA" },
  ],
  elisa: [
    { zip_code: "01304-001", street: "Rua Augusta", number: "1500", complement: "Apto 91", neighborhood: "Consolação", city: "São Paulo", state: "SP" },
  ],
  ana: [
    { zip_code: "01310-100", street: "Avenida Paulista", number: "1000", complement: "Apto 52", neighborhood: "Bela Vista", city: "São Paulo", state: "SP" },
    { zip_code: "80020-310", street: "Rua XV de Novembro", number: "500", complement: "Conj. 12", neighborhood: "Centro", city: "Curitiba", state: "PR" },
  ],
  bruno: [
    { zip_code: "22041-011", street: "Avenida Atlântica", number: "1702", complement: "Apto 801", neighborhood: "Copacabana", city: "Rio de Janeiro", state: "RJ" },
    { zip_code: "24020-000", street: "Rua da Conceição", number: "45", complement: null, neighborhood: "Centro", city: "Niterói", state: "RJ" },
  ],
  carla: [
    { zip_code: "30130-010", street: "Praça Sete de Setembro", number: "20", complement: "Apto 304", neighborhood: "Centro", city: "Belo Horizonte", state: "MG" },
    { zip_code: "74003-010", street: "Avenida Goiás", number: "900", complement: null, neighborhood: "Setor Central", city: "Goiânia", state: "GO" },
  ],
  diego: [
    { zip_code: "90010-150", street: "Rua dos Andradas", number: "1000", complement: "Apto 73", neighborhood: "Centro Histórico", city: "Porto Alegre", state: "RS" },
    { zip_code: "88010-400", street: "Rua Felipe Schmidt", number: "300", complement: null, neighborhood: "Centro", city: "Florianópolis", state: "SC" },
  ],
}

const BIRTH = ["1990-05-12", "1985-11-03", "1998-02-21", "1979-07-30", "1993-09-17"]
const CREDIT = [0, 25, 15, 0, 40]

export async function seedCustomers(client, ctx) {
  const { partnerIds, userIds } = ctx
  const customerIds = {}

  let pIdx = 0
  for (const [partnerKey, partnerId] of Object.entries(partnerIds)) {
    const list = ["dudit", "jonas"].includes(partnerKey) ? BUYERS : BUYERS.filter((b) => b.key !== "adrian")
    for (let bIdx = 0; bIdx < list.length; bIdx++) {
      const b = list[bIdx]
      const id = sid(`customer:${partnerKey}:${b.key}`)
      customerIds[`${partnerKey}:${b.key}`] = id
      const userId = userIds[b.key] || null
      const phone = `+551199000${String(1000 + pIdx * 100 + bIdx).slice(-4)}`

      await upsert(
        client,
        "customers",
        {
          id,
          partner_id: partnerId,
          name: b.name,
          email: b.email,
          phone,
          person_type: "pf",
          status: "ativo",
          is_active: true,
          user_id: userId,
          marketplace_user_id: userId,
          store_credit: CREDIT[bIdx % CREDIT.length],
          birth_date: BIRTH[bIdx % BIRTH.length],
          notes: "Cliente de demonstração para testes de ponta a ponta.",
        },
        ["id"]
      )

      const addrs = ADDRESSES[b.key] || ADDRESSES.ana
      const count = ["ana", "diego"].includes(b.key) ? 2 : 1
      for (let i = 0; i < Math.min(count, addrs.length); i++) {
        const a = addrs[i]
        await upsert(
          client,
          "addresses",
          {
            id: sid(`address:customer:${partnerKey}:${b.key}:${i}`),
            customer_id: id,
            zip_code: a.zip_code,
            street: a.street,
            number: a.number,
            complement: a.complement,
            neighborhood: a.neighborhood,
            city: a.city,
            state: a.state,
            country: "BR",
            is_default: i === 0,
            address_type: i === 0 ? "residencial" : "comercial",
          },
          ["id"]
        )
      }
    }
    pIdx++
  }

  return { customerIds }
}
