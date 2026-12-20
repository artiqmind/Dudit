import fs from "node:fs/promises"
import path from "node:path"
import sharp from "sharp"

const ICONS_DIR = path.resolve("public/icons")
const PUBLIC_DIR = path.resolve("public")
const SOURCE = path.join(ICONS_DIR, "Favicon.png")
const FAVICON_PATH = path.join(PUBLIC_DIR, "favicon.ico")
// Fundo usado onde a arte é transparente (cantos arredondados do Favicon.png).
// Precisa ser exatamente o mesmo verde do fundo da arte (#09211b, brand-dark).
// Se for outro tom, os cantos arredondados ficam visíveis como uma moldura mais
// clara em volta do ícone no app instalado (home screen / taskbar).
const BACKGROUND = "#09211b"

const ANY_SIZES = [72, 96, 128, 144, 152, 192, 384, 512]
const MASKABLE_SIZES = [192, 512]
const APPLE_TOUCH_SIZE = 180

// The maskable safe zone is the inner 80% circle. Rendering the artwork at
// 80% of the canvas keeps it fully visible after the launcher applies its mask.
const MASKABLE_CONTENT_RATIO = 0.80

async function renderAny(source, size) {
  return sharp(source)
    .flatten({ background: BACKGROUND })
    .resize(size, size, { fit: "cover" })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

async function renderMaskable(source, size) {
  const innerSize = Math.round(size * MASKABLE_CONTENT_RATIO)
  const inner = await renderAny(source, innerSize)
  const offset = Math.round((size - innerSize) / 2)

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 3,
      background: BACKGROUND,
    },
  })
    .composite([{ input: inner, top: offset, left: offset }])
    .png({ compressionLevel: 9 })
    .toBuffer()
}

// O ICO aceita PNGs embutidos (Windows Vista+ e todos os navegadores atuais).
// Montamos o diretório ICONDIR + um ICONDIRENTRY por tamanho, sem dependência
// externa (o sharp não escreve .ico).
function buildIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reservado
  header.writeUInt16LE(1, 2) // tipo 1 = ICO
  header.writeUInt16LE(images.length, 4) // quantidade

  const entries = []
  let offset = 6 + images.length * 16

  for (const { size, data } of images) {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size >= 256 ? 0 : size, 0) // largura (0 = 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1) // altura
    entry.writeUInt8(0, 2) // paleta
    entry.writeUInt8(0, 3) // reservado
    entry.writeUInt16LE(1, 4) // planos
    entry.writeUInt16LE(32, 6) // bits por pixel
    entry.writeUInt32LE(data.length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    offset += data.length
  }

  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)])
}

async function writeFavicon(source) {
  const sizes = [16, 32, 48]
  const images = []
  for (const size of sizes) {
    images.push({ size, data: await renderAny(source, size) })
  }
  const ico = buildIco(images)
  await fs.writeFile(FAVICON_PATH, ico)
  const { size } = await fs.stat(FAVICON_PATH)
  console.log(`favicon.ico -> ${sizes.join("/")} (${size} bytes)`)
}

async function writeIcon(fileName, buffer, expectedSize) {
  const filePath = path.join(ICONS_DIR, fileName)
  await fs.writeFile(filePath, buffer)
  const { width, height } = await sharp(filePath).metadata()
  if (width !== expectedSize || height !== expectedSize) {
    throw new Error(
      `${fileName}: expected ${expectedSize}x${expectedSize}, got ${width}x${height}`
    )
  }
  const { size } = await fs.stat(filePath)
  console.log(`${fileName} -> ${width}x${height} (${size} bytes)`)
}

const sourceMetadata = await sharp(SOURCE).metadata()
if (!sourceMetadata.width || !sourceMetadata.height) {
  throw new Error("Could not read the source icon dimensions")
}

for (const size of ANY_SIZES) {
  const buffer = await renderAny(SOURCE, size)
  await writeIcon(`icon-${size}x${size}.png`, buffer, size)
}

for (const size of MASKABLE_SIZES) {
  const buffer = await renderMaskable(SOURCE, size)
  await writeIcon(`icon-maskable-${size}x${size}.png`, buffer, size)
}

const appleTouch = await renderAny(SOURCE, APPLE_TOUCH_SIZE)
await writeIcon("apple-touch-icon.png", appleTouch, APPLE_TOUCH_SIZE)

await writeFavicon(SOURCE)

console.log("Icons generated from", path.relative(process.cwd(), SOURCE))
