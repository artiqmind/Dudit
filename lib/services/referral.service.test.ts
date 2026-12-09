import { describe, it, expect, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => ({}) }))
vi.mock("@/lib/crypto", () => ({
  encryptCPF: async (v: string) => `v1:${v}`,
  decryptCpfIfEncrypted: async (v: string) => v.replace(/^v\d+:/, ""),
}))

import {
  isValidCpf,
  isValidCnpj,
  validateReferralPixKey,
  normalizeEmailForAntiFraud,
  normalizeReferralCode,
  getNextReferralPayoutDate,
} from "./referral.service"

describe("referral.service — anti-fraud & validation helpers", () => {
  it("normalizes referral codes safely", () => {
    expect(normalizeReferralCode(" dudit-abc123 ")).toBe("DUDIT-ABC123")
    expect(normalizeReferralCode("ab")).toBeNull()
    expect(normalizeReferralCode(null)).toBeNull()
  })

  it("normalizes Gmail dots and +aliases for anti-fraud", () => {
    expect(normalizeEmailForAntiFraud("joao.silva+loja2@gmail.com")).toBe("joaosilva@gmail.com")
    expect(normalizeEmailForAntiFraud("JOAO.SILVA@googlemail.com")).toBe("joaosilva@gmail.com")
    expect(normalizeEmailForAntiFraud("contato+teste@empresa.com.br")).toBe("contato@empresa.com.br")
    expect(normalizeEmailForAntiFraud("invalido")).toBeNull()
  })

  it("validates CPF check digits and rejects repeated sequences", () => {
    expect(isValidCpf("52998224725")).toBe(true)
    expect(isValidCpf("529.982.247-25")).toBe(true)
    expect(isValidCpf("111.111.111-11")).toBe(false)
    expect(isValidCpf("52998224726")).toBe(false)
  })

  it("validates CNPJ check digits and rejects repeated sequences", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true)
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false)
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false)
  })

  it("validates Pix keys strictly by declared type", () => {
    expect(validateReferralPixKey("529.982.247-25", "cpf")).toEqual({
      valid: true,
      normalized: "52998224725",
    })
    expect(validateReferralPixKey("111.111.111-11", "cpf").valid).toBe(false)
    expect(validateReferralPixKey("52998224725", "email").valid).toBe(false)
    expect(validateReferralPixKey("USER@Dudit.com.br", "email")).toEqual({
      valid: true,
      normalized: "user@dudit.com.br",
    })
    expect(validateReferralPixKey("(11) 99876-5432", "phone")).toEqual({
      valid: true,
      normalized: "11998765432",
    })
    expect(validateReferralPixKey("550e8400-e29b-41d4-a716-446655440000", "random").valid).toBe(true)
    expect(validateReferralPixKey("nao-e-uuid", "random").valid).toBe(false)
    expect(validateReferralPixKey("", "cpf")).toEqual({ valid: true, normalized: null })
  })

  it("computes the next day-10 payout date shifting weekends to Monday", () => {
    // 2026-12-09 (Wed) -> next payout is 2026-12-10 (Thu)
    const dec9 = getNextReferralPayoutDate(new Date("2026-12-09T12:00:00Z"))
    expect(dec9.toISOString().slice(0, 10)).toBe("2026-12-10")

    // 2026-12-11 (Fri) -> next payout is 2027-01-10 (Sun) -> shifts to Monday 2027-01-11
    const dec11 = getNextReferralPayoutDate(new Date("2026-12-11T12:00:00Z"))
    expect(dec11.toISOString().slice(0, 10)).toBe("2027-01-11")
  })
})
