/**
 * Seed rico do marketplace Dudit (idempotente e transacional).
 *
 * Uso:
 *   node scripts/seed-marketplace.mjs             # aplica e commita
 *   node scripts/seed-marketplace.mjs --rollback  # testa tudo e desfaz (ROLLBACK)
 *
 * Não chama APIs pagas (SuperFrete/Mercado Pago): apenas popula dados locais.
 * Usuários Auth são criados via Supabase Admin API (sem envio de e-mail).
 */
import { createPgClient, createSupabaseAdmin, ensureAuthUser } from "./seed-marketplace/db.mjs"
import { DUDIT, JONAS, ADRIAN_USER, USERS, PARTNERS } from "./seed-marketplace/config.mjs"
import { seedPartners } from "./seed-marketplace/seed-partners.mjs"
import { seedCatalog } from "./seed-marketplace/seed-catalog.mjs"
import { seedServices } from "./seed-marketplace/seed-services.mjs"
import { seedCustomers } from "./seed-marketplace/seed-customers.mjs"
import { seedRecurring } from "./seed-marketplace/seed-recurring.mjs"
import { seedMarketing } from "./seed-marketplace/seed-marketing.mjs"
import { seedContent } from "./seed-marketplace/seed-content.mjs"
import { seedReviews } from "./seed-marketplace/seed-reviews.mjs"

const ROLLBACK_ONLY = process.argv.includes("--rollback")

async function main() {
  const pg = createPgClient()
  await pg.connect()
  const supabase = createSupabaseAdmin()

  console.log("→ Garantindo usuários de autenticação (Supabase Auth)...")
  const userIds = {
    dudit: DUDIT.user,
    jonas: JONAS.user,
    adrian: ADRIAN_USER,
  }
  const userIdByEmail = {
    "usedudit@gmail.com": DUDIT.user,
    "adrian.murilo83@gmail.com": ADRIAN_USER,
  }
  for (const u of USERS) {
    const row = await ensureAuthUser(pg, supabase, { email: u.email, name: u.name, partner: Boolean(u.partner) })
    userIds[u.key] = row.id
    userIdByEmail[u.email.toLowerCase()] = row.id
    console.log(`   • ${u.email} → ${row.id}`)
  }

  console.log("→ Iniciando transação do seed...")
  await pg.query("BEGIN")

  try {
    const ctx = { userIds, userIdByEmail }
    const partnersResult = await seedPartners(pg, ctx)
    Object.assign(ctx, partnersResult)

    const catalogResult = await seedCatalog(pg, ctx)
    Object.assign(ctx, catalogResult)

    const servicesResult = await seedServices(pg, ctx)
    Object.assign(ctx, servicesResult)

    const customersResult = await seedCustomers(pg, ctx)
    Object.assign(ctx, customersResult)

    const recurringResult = await seedRecurring(pg, ctx)
    Object.assign(ctx, recurringResult)

    await seedMarketing(pg, ctx)
    await seedContent(pg, ctx)
    await seedReviews(pg, ctx)

    // Resumo dentro da transação
    const summary = await pg.query(`
      SELECT
        (SELECT count(*)::int FROM products WHERE deleted_at IS NULL) AS products,
        (SELECT count(*)::int FROM product_variants) AS variants,
        (SELECT count(*)::int FROM services) AS services,
        (SELECT count(*)::int FROM stores) AS stores,
        (SELECT count(*)::int FROM customers) AS customers,
        (SELECT count(*)::int FROM coupons) AS coupons,
        (SELECT count(*)::int FROM campaigns) AS campaigns,
        (SELECT count(*)::int FROM promotions) AS promotions,
        (SELECT count(*)::int FROM collections) AS collections,
        (SELECT count(*)::int FROM collection_items) AS collection_items,
        (SELECT count(*)::int FROM community_videos) AS community_videos,
        (SELECT count(*)::int FROM reviews) AS reviews,
        (SELECT count(*)::int FROM orders) AS orders,
        (SELECT count(*)::int FROM recurring_plans) AS recurring_plans,
        (SELECT count(*)::int FROM recurring_subscriptions) AS recurring_subscriptions,
        (SELECT count(*)::int FROM delivery_settings) AS delivery_settings,
        (SELECT count(*)::int FROM delivery_fee_rules) AS delivery_fee_rules,
        (SELECT count(*)::int FROM carrier_free_shipping_rules) AS carrier_free_shipping_rules,
        (SELECT count(*)::int FROM partner_addons) AS partner_addons
    `)
    console.log("→ Resumo pós-seed:", JSON.stringify(summary.rows[0], null, 2))

    if (ROLLBACK_ONLY) {
      await pg.query("ROLLBACK")
      console.log("✓ Execução em modo --rollback concluída (nada foi persistido).")
    } else {
      await pg.query("COMMIT")
      console.log("✓ Seed aplicado e commitado com sucesso.")
    }
  } catch (err) {
    await pg.query("ROLLBACK").catch(() => {})
    console.error("✗ Erro durante o seed (rollback efetuado):", err)
    process.exitCode = 1
  } finally {
    await pg.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
