import { readFile } from "node:fs/promises"
import path from "node:path"
import { marked } from "marked"

export async function renderLegalDocument(filename: string) {
  const text = await readFile(path.join(process.cwd(), "content", "legal", filename), "utf8")
  return marked.parse(text, { async: false, gfm: true })
}
