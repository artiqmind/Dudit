import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_SIZE = {
    width: 1200,
    height: 630,
} as const;

export const OG_CONTENT_TYPE = "image/png" as const;

export const DEFAULT_OG_MASCOT = "Funcionarios.png";

export interface DuditOgImageOptions {
    eyebrow: string;
    title: string;
    highlight?: string;
    subtitle: string;
    pills: string[];
    urlPath?: string;
    /** Nome do arquivo em public/images/mascots/ (padrão: "Funcionarios.png"). */
    mascot?: string;
    /** Rótulo do botão estilo pílula dos banners da Dudit (ex: "Descobrir", "Anunciar agora"). */
    ctaLabel?: string;
}

const imageDataUriCache = new Map<string, string>();
let fontsPromise: Promise<Array<{ name: string; data: Buffer; weight: 500 | 700 | 800; style: "normal" }>> | null = null;

async function readImageAsDataUri(relativePath: string): Promise<string> {
    const cached = imageDataUriCache.get(relativePath);
    if (cached) return cached;

    const buffer = await readFile(join(process.cwd(), relativePath));
    const ext = relativePath.toLowerCase().endsWith(".webp") ? "webp" : "png";
    const uri = `data:image/${ext};base64,${buffer.toString("base64")}`;
    imageDataUriCache.set(relativePath, uri);
    return uri;
}

async function getMascotDataUri(mascotFile?: string): Promise<string> {
    const file = mascotFile || DEFAULT_OG_MASCOT;
    try {
        return await readImageAsDataUri(join("public", "images", "mascots", file));
    } catch {
        return readImageAsDataUri(join("public", "images", "mascots", DEFAULT_OG_MASCOT));
    }
}

async function getFonts() {
    if (!fontsPromise) {
        fontsPromise = Promise.all([
            readFile(join(process.cwd(), "lib", "seo", "fonts", "PlusJakartaSans-Medium.ttf")).then((data) => ({
                name: "Plus Jakarta Sans",
                data,
                weight: 500 as const,
                style: "normal" as const,
            })),
            readFile(join(process.cwd(), "lib", "seo", "fonts", "PlusJakartaSans-Bold.ttf")).then((data) => ({
                name: "Plus Jakarta Sans",
                data,
                weight: 700 as const,
                style: "normal" as const,
            })),
            readFile(join(process.cwd(), "lib", "seo", "fonts", "PlusJakartaSans-ExtraBold.ttf")).then((data) => ({
                name: "Plus Jakarta Sans",
                data,
                weight: 800 as const,
                style: "normal" as const,
            })),
        ]);
    }
    return fontsPromise;
}

// Pontos sutis de "estrelinhas" nas laterais verde escuro, igual aos banners da Dudit
const LEFT_STARS = [
    { x: 18, y: 42, r: 2.5, o: 0.45 },
    { x: 46, y: 98, r: 1.8, o: 0.35 },
    { x: 26, y: 178, r: 3, o: 0.5 },
    { x: 52, y: 262, r: 2, o: 0.3 },
    { x: 16, y: 344, r: 2.2, o: 0.45 },
    { x: 44, y: 430, r: 2.8, o: 0.4 },
    { x: 22, y: 518, r: 2, o: 0.35 },
    { x: 50, y: 582, r: 3, o: 0.5 },
];

const RIGHT_STARS = [
    { x: 1020, y: 44, r: 2.6, o: 0.45 },
    { x: 1112, y: 38, r: 2, o: 0.35 },
    { x: 1168, y: 88, r: 3, o: 0.5 },
    { x: 1074, y: 92, r: 1.8, o: 0.3 },
    { x: 1152, y: 196, r: 2.4, o: 0.4 },
    { x: 1180, y: 312, r: 2, o: 0.35 },
    { x: 1162, y: 454, r: 2.8, o: 0.45 },
    { x: 1094, y: 548, r: 2.4, o: 0.4 },
    { x: 1018, y: 584, r: 3, o: 0.5 },
    { x: 1164, y: 590, r: 2, o: 0.35 },
];

// 10 lóbulos formando a nuvem laranja característica dos banners da Dudit
const CLOUD_LOBES = Array.from({ length: 10 }, (_, i) => {
    const angle = (i * Math.PI * 2) / 10;
    return {
        cx: 200 + Math.cos(angle) * 114,
        cy: 200 + Math.sin(angle) * 114,
        r: 68,
    };
});

/**
 * Gera uma capa Open Graph (1200x630 PNG) seguindo o padrão visual dos banners da Dudit:
 * laterais verde escuro com pontos sutis, centro verde claro, destaque laranja, botão pílula e Dino.
 */
export async function createDuditOgImage({
    eyebrow,
    title,
    highlight,
    subtitle,
    pills,
    urlPath = "dudit.com.br",
    mascot = DEFAULT_OG_MASCOT,
    ctaLabel = "Saiba mais",
}: DuditOgImageOptions): Promise<ImageResponse> {
    const [logoDataUri, mascotDataUri, fonts] = await Promise.all([
        readImageAsDataUri(join("public", "images", "Logo.png")),
        getMascotDataUri(mascot),
        getFonts(),
    ]);

    const titleFontSize = title.length > 30 ? 44 : 48;
    const highlightFontSize = highlight && highlight.length > 26 ? 38 : 42;

    return new ImageResponse(
        (
            <div
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    position: "relative",
                    backgroundColor: "#10261d",
                    fontFamily: "Plus Jakarta Sans",
                    overflow: "hidden",
                }}
            >
                {/* Fundo estrelado nas duas laterais verde escuro */}
                <svg
                    width="1200"
                    height="630"
                    viewBox="0 0 1200 630"
                    style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                    }}
                >
                    {[...LEFT_STARS, ...RIGHT_STARS].map((s, idx) => (
                        <circle
                            key={idx}
                            cx={s.x}
                            cy={s.y}
                            r={s.r}
                            fill={`rgba(232, 248, 238, ${s.o})`}
                        />
                    ))}
                </svg>

                {/* Painel central verde claro (enquadrado pelo verde escuro dos dois lados) */}
                <div
                    style={{
                        position: "absolute",
                        top: 22,
                        bottom: 22,
                        left: 68,
                        width: 896,
                        backgroundColor: "#f3faf4",
                        borderRadius: 36,
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        padding: "40px 206px 38px 52px",
                    }}
                >
                    {/* Topo: Logo Dudit + Eyebrow laranja */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 18,
                        }}
                    >
                        <img
                            src={logoDataUri}
                            alt="Dudit"
                            width={140}
                            height={44}
                            style={{ objectFit: "contain" }}
                        />

                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                backgroundColor: "#fba409",
                                color: "#10261d",
                                fontSize: 15,
                                fontWeight: 800,
                                letterSpacing: 1,
                                textTransform: "uppercase",
                                padding: "8px 18px",
                                borderRadius: 999,
                            }}
                        >
                            {eyebrow}
                        </div>
                    </div>

                    {/* Centro: Título + Destaque laranja + Subtítulo */}
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 12,
                        }}
                    >
                        <div
                            style={{
                                display: "flex",
                                fontSize: titleFontSize,
                                fontWeight: 800,
                                lineHeight: 1.08,
                                letterSpacing: -1.1,
                                color: "#10261d",
                            }}
                        >
                            {title}
                        </div>

                        {highlight ? (
                            <div
                                style={{
                                    display: "flex",
                                    alignSelf: "flex-start",
                                    backgroundColor: "#fba409",
                                    color: "#10261d",
                                    fontSize: highlightFontSize,
                                    fontWeight: 800,
                                    lineHeight: 1.12,
                                    letterSpacing: -0.9,
                                    padding: "8px 20px 10px 20px",
                                    borderRadius: 16,
                                }}
                            >
                                {highlight}
                            </div>
                        ) : null}

                        <div
                            style={{
                                display: "flex",
                                fontSize: 21,
                                fontWeight: 500,
                                lineHeight: 1.4,
                                color: "#2d4a3e",
                                marginTop: 6,
                                maxWidth: 620,
                            }}
                        >
                            {subtitle}
                        </div>
                    </div>

                    {/* Rodapé: Pílulas + Botão estilo banner + Domínio */}
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 16,
                        }}
                    >
                        {pills.length > 0 ? (
                            <div
                                style={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    alignItems: "center",
                                    gap: 10,
                                }}
                            >
                                {pills.slice(0, 3).map((pill) => (
                                    <div
                                        key={pill}
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            backgroundColor: "#e3f3e6",
                                            border: "1.5px solid #c2e0c8",
                                            color: "#10261d",
                                            fontSize: 15,
                                            fontWeight: 700,
                                            padding: "6px 14px",
                                            borderRadius: 999,
                                        }}
                                    >
                                        {pill}
                                    </div>
                                ))}
                            </div>
                        ) : null}

                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 20,
                            }}
                        >
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    border: "2px solid #10261d",
                                    backgroundColor: "#ffffff",
                                    color: "#10261d",
                                    fontSize: 18,
                                    fontWeight: 700,
                                    padding: "10px 28px",
                                    borderRadius: 999,
                                }}
                            >
                                {ctaLabel}
                            </div>

                            <div
                                style={{
                                    display: "flex",
                                    fontSize: 17,
                                    fontWeight: 700,
                                    color: "#4a6b5c",
                                }}
                            >
                                {urlPath}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Nuvem laranja + Dino sobrepondo a transição entre o verde claro e o verde escuro da direita */}
                <div
                    style={{
                        position: "absolute",
                        right: 46,
                        top: 115,
                        width: 400,
                        height: 400,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <svg
                        width="400"
                        height="400"
                        viewBox="0 0 400 400"
                        style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                        }}
                    >
                        <circle cx="200" cy="200" r="134" fill="#fba409" />
                        {CLOUD_LOBES.map((lobe, idx) => (
                            <circle
                                key={idx}
                                cx={lobe.cx}
                                cy={lobe.cy}
                                r={lobe.r}
                                fill="#fba409"
                            />
                        ))}
                    </svg>

                    <img
                        src={mascotDataUri}
                        alt="Mascote Dudit"
                        width={326}
                        height={326}
                        style={{
                            objectFit: "contain",
                            position: "relative",
                            marginTop: 8,
                        }}
                    />
                </div>
            </div>
        ),
        {
            ...OG_SIZE,
            fonts,
        }
    );
}
