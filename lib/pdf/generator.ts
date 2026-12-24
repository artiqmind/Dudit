import type { Browser, Page } from "puppeteer-core"
import { execSync } from "node:child_process"

/**
 * Server-side function that launches a headless browser, sets authentication cookies,
 * navigates to the print template, and returns a binary PDF buffer.
 */
let globalBrowserPromise: Promise<Browser> | null = null
let globalBrowser: Browser | null = null

/**
 * O browser reaproveitado custa 100-200 MB de RSS. Num container pequeno ele não
 * pode ficar residente para sempre só porque um PDF foi gerado ontem: por padrão,
 * o Chromium é fechado após 3 minutos sem requisições (sobrescrevível via
 * DUDIT_PDF_BROWSER_IDLE_MS; defina "0" para manter residente).
 */
const DEFAULT_PDF_BROWSER_IDLE_MS = 180_000
const DEFAULT_PDF_MAX_CONCURRENCY = 3
let activePdfRequests = 0
let idleCloseTimer: ReturnType<typeof setTimeout> | null = null
const pdfWaitQueue: Array<() => void> = []

function getMaxPdfConcurrency(): number {
    const parsed = Number(process.env.DUDIT_PDF_MAX_CONCURRENCY)
    return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : DEFAULT_PDF_MAX_CONCURRENCY
}

async function acquirePdfSlot(): Promise<void> {
    if (activePdfRequests < getMaxPdfConcurrency()) {
        activePdfRequests += 1
        return
    }
    await new Promise<void>((resolve) => {
        pdfWaitQueue.push(() => {
            activePdfRequests += 1
            resolve()
        })
    })
}

function releasePdfSlot(): void {
    activePdfRequests = Math.max(0, activePdfRequests - 1)
    const next = pdfWaitQueue.shift()
    if (next) {
        next()
    } else if (activePdfRequests === 0) {
        scheduleIdleClose()
    }
}

function getIdleCloseMs(): number {
    const raw = process.env.DUDIT_PDF_BROWSER_IDLE_MS
    if (raw === undefined || raw.trim() === "") return DEFAULT_PDF_BROWSER_IDLE_MS
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_PDF_BROWSER_IDLE_MS
}

function cancelIdleClose() {
    if (idleCloseTimer) {
        clearTimeout(idleCloseTimer)
        idleCloseTimer = null
    }
}

function scheduleIdleClose() {
    const idleMs = getIdleCloseMs()
    if (idleMs <= 0) return

    cancelIdleClose()
    idleCloseTimer = setTimeout(() => {
        idleCloseTimer = null
        if (activePdfRequests > 0) return

        const browser = globalBrowser
        globalBrowser = null
        globalBrowserPromise = null
        if (!browser) return

        console.info(`[PDF] Fechando Chromium ocioso há ${idleMs} ms para liberar memória.`)
        browser.close().catch(() => { })
    }, idleMs)

    // Não segura o processo vivo só por causa do timer.
    idleCloseTimer.unref?.()
}

async function getBrowser(): Promise<Browser> {
    if (globalBrowser && globalBrowser.connected) {
        cancelIdleClose()
        return globalBrowser
    }
    if (globalBrowserPromise) {
        return globalBrowserPromise
    }

    globalBrowserPromise = (async () => {
        const puppeteer = (await import("puppeteer-core")).default
        const isProd = process.env.NODE_ENV === "production" || !!process.env.RAILWAY_ENVIRONMENT
        const fs = await import("fs")
        let executablePath = ""

        if (isProd) {
            if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) {
                executablePath = process.env.CHROMIUM_PATH
            }

            if (!executablePath) {
                const linuxCandidates = [
                    "/usr/bin/chromium",
                    "/usr/bin/chromium-browser",
                    "/usr/bin/google-chrome-stable",
                    "/usr/bin/google-chrome",
                ]
                for (const candidate of linuxCandidates) {
                    if (fs.existsSync(candidate)) {
                        executablePath = candidate
                        break
                    }
                }
            }

            if (!executablePath) {
                const commands = ["which chromium", "which chromium-browser", "which google-chrome", "which google-chrome-stable"]
                for (const cmd of commands) {
                    try {
                        const result = execSync(cmd).toString().trim()
                        if (result && fs.existsSync(result)) {
                            executablePath = result
                            break
                        }
                    } catch { }
                }
            }

            if (!executablePath) {
                try {
                    const sparticuzChromium = (await import("@sparticuz/chromium")).default
                    executablePath = await sparticuzChromium.executablePath()
                } catch { }
            }

            if (!executablePath) {
                throw new Error("Chromium não encontrado no servidor.")
            }
        } else {
            // Local environment browser fallback (Windows / macOS / Linux)
            if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) {
                executablePath = process.env.CHROMIUM_PATH
            }

            if (!executablePath) {
                const paths = [
                    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
                    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
                    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
                    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
                    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                    "/usr/bin/google-chrome",
                    "/usr/bin/chromium",
                    "/usr/bin/chromium-browser",
                ]

                for (const p of paths) {
                    if (fs.existsSync(p)) {
                        executablePath = p
                        break
                    }
                }
            }

            if (!executablePath) {
                try {
                    const sparticuzChromium = (await import("@sparticuz/chromium")).default
                    executablePath = await sparticuzChromium.executablePath()
                } catch { }
            }

            if (!executablePath) {
                throw new Error(
                    "Nenhum executável de navegador local encontrado (Chrome ou Edge). " +
                    "Por favor, instale o Google Chrome ou Microsoft Edge para desenvolvimento local."
                )
            }
        }

        const browserInstance = (await puppeteer.launch({
            executablePath,
            headless: true,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu",
                "--no-zygote",
                "--disable-background-networking",
                "--disable-background-timer-throttling",
                "--disable-breakpad",
                "--disable-component-update",
                "--disable-default-apps",
                "--disable-domain-reliability",
                "--disable-extensions",
                "--disable-features=AudioServiceOutOfProcess,TranslateUI",
                "--disable-hang-monitor",
                "--disable-ipc-flooding-protection",
                "--disable-notifications",
                "--disable-offer-store-unmasked-wallet-cards",
                "--disable-popup-blocking",
                "--disable-print-preview",
                "--disable-prompt-on-repost",
                "--disable-renderer-backgrounding",
                "--disable-speech-api",
                "--disable-sync",
                "--hide-scrollbars",
                "--metrics-recording-only",
                "--mute-audio",
                "--no-default-browser-check",
                "--no-first-run",
                "--no-pings",
                "--password-store=basic",
                "--use-mock-keychain",
            ],
            protocolTimeout: 60000,
        })) as unknown as Browser

        browserInstance.on("disconnected", () => {
            globalBrowser = null
            globalBrowserPromise = null
        })

        globalBrowser = browserInstance
        return browserInstance
    })()

    try {
        return await globalBrowserPromise
    } catch (err) {
        globalBrowserPromise = null
        globalBrowser = null
        throw err
    }
}

/**
 * Server-side function that launches a headless browser, sets authentication cookies,
 * navigates to the print template, and returns a binary PDF buffer.
 */
export async function generatePdf(url: string, nextCookies: any[]): Promise<Buffer> {
    await acquirePdfSlot()
    let context: Awaited<ReturnType<Browser["createBrowserContext"]>> | null = null
    let page: Page | null = null

    try {
        const browser = await getBrowser()
        // SECURITY: Isolate every PDF render in its own incognito BrowserContext so
        // cookies and cache are never shared across concurrent or sequential tenants.
        context = await browser.createBrowserContext()
        page = await context.newPage()

        const urlObj = new URL(url)
        const formatParam = urlObj.searchParams.get("format")
        const isThermal58 = formatParam === "thermal-58"
        const isThermal = formatParam === "thermal" || isThermal58 || (formatParam !== "a4" && urlObj.pathname.includes("/print/caixa"))

        // SECURITY: Scope session cookies strictly to the target local origin via page.setCookie
        // instead of page.setExtraHTTPHeaders({ Cookie }), which would exfiltrate cookies to third-party origins.
        if (Array.isArray(nextCookies) && nextCookies.length > 0) {
            const puppeteerCookies = nextCookies.map((cookie) => ({
                name: cookie.name,
                value: cookie.value,
                url: urlObj.origin,
                domain: urlObj.hostname,
                path: "/",
                secure: urlObj.protocol === "https:",
                httpOnly: true,
            }))

            try {
                await page.setCookie(...puppeteerCookies)
            } catch { }
        }

        if (isThermal) {
            // Thermal receipt width: 80mm (~302px at 96 DPI) or 58mm (~219px at 96 DPI) for narrow bobina.
            // deviceScaleFactor 2 for crisp fonts & barcodes
            await page.setViewport({
                width: isThermal58 ? 219 : 302,
                height: 800,
                deviceScaleFactor: 2,
            })
        } else {
            // Standard A4 rendering dimensions (794px width at 96 DPI)
            await page.setViewport({
                width: 794,
                height: 1078,
                deviceScaleFactor: 2,
            })
        }

        // Set headless flag so PrintLayout doesn't trigger auto-print timer
        urlObj.searchParams.set("headless", "true")

        // Intercept network requests to abort heavy ads, trackers, media, analytics, and SSRF targets
        await page.setRequestInterception(true)
        page.on("request", (req) => {
            const resourceType = req.resourceType()
            const reqUrl = req.url()

            // Block non-HTTP(S) schemes (except data:/blob:) and private/metadata IPs outside target origin
            if (!reqUrl.startsWith("data:") && !reqUrl.startsWith("blob:")) {
                try {
                    const parsed = new URL(reqUrl)
                    const isTargetOrigin = parsed.origin === urlObj.origin
                    if (!isTargetOrigin) {
                        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
                            req.abort().catch(() => {})
                            return
                        }
                        const host = parsed.hostname.toLowerCase()
                        const isBlockedInternal =
                            host === "localhost" ||
                            host === "0.0.0.0" ||
                            host === "[::1]" ||
                            host === "metadata.google.internal" ||
                            /^127\./.test(host) ||
                            /^10\./.test(host) ||
                            /^169\.254\./.test(host) ||
                            /^192\.168\./.test(host) ||
                            /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
                            /^\[?(fc|fd|fe[89ab])/i.test(host)
                        if (isBlockedInternal) {
                            req.abort().catch(() => {})
                            return
                        }
                    }
                } catch {
                    req.abort().catch(() => {})
                    return
                }
            }

            if (
                resourceType === "media" ||
                resourceType === "eventsource" ||
                resourceType === "websocket" ||
                reqUrl.includes("googlesyndication") ||
                reqUrl.includes("googleadservices") ||
                reqUrl.includes("doubleclick") ||
                reqUrl.includes("analytics") ||
                reqUrl.includes("sentry")
            ) {
                req.abort().catch(() => {})
                return
            }
            req.continue().catch(() => {})
        })

        // Emulate light color scheme
        await page.emulateMediaFeatures([
            { name: "prefers-color-scheme", value: "light" },
        ])

        // Open internal print URL - fast DOM lifecycle
        await page.goto(urlObj.toString(), {
            waitUntil: "domcontentloaded",
            timeout: 10000,
        })

        // Wait for main print container or thermal receipt element to be rendered in DOM
        try {
            await page.waitForSelector(".sale-receipt-thermal-print, .pdf-print-container, .pdf-print-page", {
                timeout: 4000,
            })
        } catch { }

        // Remove dark mode classes and force light color scheme on document
        await page.evaluate(() => {
            document.documentElement.classList.remove("dark")
            document.body.classList.remove("dark")
            document.documentElement.style.colorScheme = "light"
        })

        // Fast check: wait for fonts and images to be ready
        await page.evaluate(async () => {
            await Promise.race([
                document.fonts ? document.fonts.ready : Promise.resolve(),
                new Promise((r) => setTimeout(r, 400)),
            ])
            const images = Array.from(document.images)
            await Promise.all(
                images.map((img) => {
                    if (img.complete) return Promise.resolve()
                    return new Promise((resolve) => {
                        img.onload = resolve
                        img.onerror = resolve
                        setTimeout(resolve, 300)
                    })
                })
            )
        })

        // Inject styles ensuring .no-print is removed, dark mode is neutralized, and text is pure black #000000
        await page.addStyleTag({
            content: `
                .no-print { display: none !important; }
                html, body, :root, .dark {
                    background-color: #ffffff !important;
                    color: #000000 !important;
                    margin: 0 !important;
                    padding: 0 !important;
                    color-scheme: light !important;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                .sale-receipt-thermal-print,
                .sale-receipt-thermal-print *,
                .thermal-receipt-root,
                .thermal-receipt-root * {
                    color: #000000 !important;
                    border-color: #000000 !important;
                    -webkit-text-fill-color: #000000 !important;
                    text-shadow: none !important;
                    opacity: 1 !important;
                }
                .sale-receipt-thermal-print {
                    margin: 0 auto !important;
                    background-color: #ffffff !important;
                    box-shadow: none !important;
                    border: none !important;
                }

                /* DRE: prevent table rows from splitting across pages */
                .dre-a4-print tr,
                .dre-a4-print .break-inside-avoid,
                .dre-a4-print thead tr,
                .dre-a4-print tbody tr {
                    break-inside: avoid !important;
                    page-break-inside: avoid !important;
                }

                /* All A4 receipt print classes: prevent table row splitting */
                .sale-receipt-a4-print tr,
                .sale-receipt-a4-print thead tr,
                .sale-receipt-a4-print tbody tr,
                .quote-a4-print tr,
                .quote-a4-print thead tr,
                .quote-a4-print tbody tr {
                    break-inside: avoid !important;
                    page-break-inside: avoid !important;
                }

                /* Force each page iteration to split into a new page in the PDF */
                .pdf-print-page {
                    page-break-after: always !important;
                    break-after: page !important;
                    position: relative !important;
                    box-shadow: none !important;
                    border: none !important;
                    border-radius: 0 !important;
                }
                .pdf-print-page:last-child {
                    page-break-after: avoid !important;
                    break-after: avoid !important;
                }
            `,
        })

        if (isThermal) {
            // Emulate screen media to ensure layout and dimensions exactly match thermal receipt preview
            await page.emulateMediaType("screen")

            // Calculate exact height of thermal receipt content to create a continuous roll PDF
            const contentHeightPx = await page.evaluate(() => {
                const thermalEl = document.querySelector(".sale-receipt-thermal-print") as HTMLElement | null
                if (thermalEl) {
                    const rect = thermalEl.getBoundingClientRect()
                    return Math.max(thermalEl.scrollHeight, thermalEl.offsetHeight, Math.ceil(rect.height))
                }
                const containerEl = document.querySelector(".pdf-print-container") as HTMLElement | null
                if (containerEl) {
                    const rect = containerEl.getBoundingClientRect()
                    return Math.max(containerEl.scrollHeight, containerEl.offsetHeight, Math.ceil(rect.height))
                }
                return Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, 400)
            })

            const targetHeightPx = Math.max(Math.ceil(contentHeightPx + 4), 100)

            // Generate exact-width thermal receipt PDF (80mm or narrow 58mm) with continuous height
            const pdfWidth = isThermal58 ? "58mm" : "80mm"
            const pdfBuffer = await page.pdf({
                width: pdfWidth,
                height: `${targetHeightPx}px`,
                printBackground: true,
                margin: {
                    top: "0mm",
                    right: "0mm",
                    bottom: "0mm",
                    left: "0mm",
                },
                preferCSSPageSize: false,
            })

            return Buffer.from(pdfBuffer)
        } else {
            // Render standard A4 PDF
            const pdfBuffer = await page.pdf({
                format: "A4",
                printBackground: true,
                margin: {
                    top: "0mm",
                    right: "0mm",
                    bottom: "0mm",
                    left: "0mm",
                },
                preferCSSPageSize: true,
            })

            return Buffer.from(pdfBuffer)
        }
    } finally {
        if (page) await page.close().catch(() => { })
        if (context) await context.close().catch(() => { })
        releasePdfSlot()
    }
}
