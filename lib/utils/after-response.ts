import "server-only"

import { after } from "next/server"

/**
 * Schedules background work to run after the current response is sent.
 *
 * The task is started immediately (so it overlaps with the response) and also
 * registered with Next.js `after()` so the runtime keeps it alive until it
 * settles, including in serverless deployments. Outside a request scope (unit
 * tests, scripts) `after()` throws; the task still runs best-effort.
 */
export function runAfterResponse(task: () => Promise<unknown>): void {
    const promise = Promise.resolve()
        .then(task)
        .catch((err) => {
            console.error("[after-response] Background task failed:", err)
        })

    try {
        after(() => promise)
    } catch {
        // Outside a request scope: the promise is already running.
    }
}
