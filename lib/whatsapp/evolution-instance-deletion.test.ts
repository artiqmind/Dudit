import { afterEach, describe, expect, it, vi } from "vitest"
import {
  deleteEvolutionInstance,
  resolveEvolutionDeletionTarget,
} from "./evolution-instance-deletion"

describe("evolution-instance-deletion", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it("normalizes stored api_url without protocol when resolving target", () => {
    vi.stubEnv("EVOLUTION_API_KEY", "env-key")
    const target = resolveEvolutionDeletionTarget({
      api_url: "evolution-api.example.com/",
      api_key_encrypted: null,
    })

    expect(target).toEqual({
      apiUrl: "https://evolution-api.example.com",
      apiKey: "env-key",
    })
  })

  it("falls back to env URL when connection has none", () => {
    vi.stubEnv("EVOLUTION_API_URL", "https://evolution-api.example.com/")
    vi.stubEnv("EVOLUTION_API_KEY", "env-key")
    const target = resolveEvolutionDeletionTarget({})

    expect(target).toEqual({
      apiUrl: "https://evolution-api.example.com",
      apiKey: "env-key",
    })
  })

  it("deletes instance using normalized https URL and counts 404 as deleted", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))

    await expect(
      deleteEvolutionInstance({
        apiUrl: "https://evolution-api.example.com",
        apiKey: "secret-key",
        instanceName: "dudit_test",
      }),
    ).resolves.toBe("deleted")

    await expect(
      deleteEvolutionInstance({
        apiUrl: "https://evolution-api.example.com",
        apiKey: "secret-key",
        instanceName: "dudit_test",
      }),
    ).resolves.toBe("not_found")

    expect(fetchMock).toHaveBeenCalledWith(
      "https://evolution-api.example.com/instance/delete/dudit_test",
      expect.objectContaining({
        method: "DELETE",
        headers: { apikey: "secret-key" },
      }),
    )
  })
})
