import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * Versionamento automático dos ícones do PWA/app instalado.
 *
 * Os arquivos ficam em URLs estáveis (`/icons/icon-192x192.png`), e tanto o
 * cache HTTP quanto o WebAPK do Android guardam a arte antiga por muito tempo.
 * Colocar um hash do conteúdo na query string (`?v=<hash>`) muda a URL quando
 * a arte muda, o que:
 *   - invalida o cache de browser/CDN;
 *   - faz o Chrome detectar mudança no manifest e atualizar o ícone do app
 *     já instalado na home screen.
 *
 * Antes a versão era manual (`?v=4`) e só mudava se alguém lembrasse de
 * incrementar o número — por isso o ícone seguia antigo depois dos deploys.
 */
const ICON_FILES = [
  "favicon.ico",
  "icons/apple-touch-icon.png",
  "icons/icon-192x192.png",
  "icons/icon-512x512.png",
  "icons/icon-maskable-512x512.png",
]

function iconVersion(): string {
  const hash = createHash("sha256")
  for (const file of ICON_FILES) {
    try {
      hash.update(readFileSync(path.join(process.cwd(), "public", file)))
    } catch {
      // Arquivo ausente no ambiente de build: cai no nome do arquivo pra
      // manter a versão determinística.
      hash.update(file)
    }
  }
  return hash.digest("hex").slice(0, 8)
}

/** Hash curto do conteúdo dos ícones, usado como `?v=` (cache busting). */
export const PWA_ICON_VERSION = iconVersion()

/** Aplica o `?v=` atual a uma URL de ícone em `public/`. */
export function versionedIconUrl(url: string): string {
  return `${url}?v=${PWA_ICON_VERSION}`
}
