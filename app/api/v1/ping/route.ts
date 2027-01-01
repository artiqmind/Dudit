import { NextResponse, type NextRequest } from "next/server"
import { authenticatePublicApiRequest } from "@/lib/services/public-api/auth"

/**
 * GET /api/v1/ping
 *
 * Verifies that the API key is valid and active, returning the partner ID and granted scopes.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticatePublicApiRequest(request)
  if (!auth.ok) return auth.response

  return NextResponse.json(
    {
      ok: true,
      pong: true,
      partner_id: auth.context.partnerId,
      scopes: auth.context.scopes,
      server_time: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  )
}
