export interface DirEntry {
  name: string
  url: string
  isDir: boolean
  isMarkdown: boolean
}

const MARKDOWN_EXT_RE = /\.(md|mdx|mkd|markdown)$/i

export function isMarkdownFile(name: string): boolean {
  return MARKDOWN_EXT_RE.test(name)
}

export function getDirUrl(fileUrl: string): string | null {
  try {
    const parsed = new URL(fileUrl)
    if (parsed.protocol !== 'file:') {
      return null
    }
    parsed.search = ''
    parsed.hash = ''
    const lastSlash = parsed.pathname.lastIndexOf('/')
    parsed.pathname = lastSlash >= 0 ? parsed.pathname.slice(0, lastSlash + 1) : '/'
    return parsed.href
  } catch {
    return null
  }
}

export function getParentDirUrl(dirUrl: string): string | null {
  try {
    const parsed = new URL(dirUrl)
    if (parsed.protocol !== 'file:') {
      return null
    }
    const trimmed = parsed.pathname.replace(/\/+$/, '')
    if (!trimmed) {
      return null
    }
    const lastSlash = trimmed.lastIndexOf('/')
    parsed.pathname = lastSlash >= 0 ? trimmed.slice(0, lastSlash + 1) : '/'
    parsed.search = ''
    parsed.hash = ''
    return parsed.href
  } catch {
    return null
  }
}

export function getDirName(dirUrl: string): string {
  try {
    const parsed = new URL(dirUrl)
    const trimmed = parsed.pathname.replace(/\/+$/, '')
    if (!trimmed) {
      return '/'
    }
    const lastSlash = trimmed.lastIndexOf('/')
    const rawName = lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed
    return decodeURIComponent(rawName) || '/'
  } catch {
    return dirUrl
  }
}

export function normalizeFileUrl(url: string): string {
  try {
    const parsed = new URL(url)
    parsed.search = ''
    parsed.hash = ''
    return parsed.href
  } catch {
    return url
  }
}

function unquoteJsString(quoted: string): string {
  try {
    return JSON.parse(quoted)
  } catch {
    return quoted.slice(1, -1).replace(/\\(.)/g, '$1')
  }
}

function sortEntries(entries: DirEntry[]): DirEntry[] {
  return entries.sort((a, b) => {
    if (a.isDir !== b.isDir) {
      return a.isDir ? -1 : 1
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  })
}

export function parseDirectoryListing(
  html: string,
  baseDirUrl: string,
): DirEntry[] {
  if (!html) {
    return []
  }

  const entries: DirEntry[] = []
  const seen = new Set<string>()
  const addRowRe =
    /addRow\(\s*("(?:\\.|[^"\\])*")\s*,\s*("(?:\\.|[^"\\])*")\s*,\s*(0|1|true|false)/g

  let match: RegExpExecArray | null
  while ((match = addRowRe.exec(html)) !== null) {
    const name = unquoteJsString(match[1])
    const rawHref = unquoteJsString(match[2])
    const isDir = match[3] === '1' || match[3] === 'true'

    if (!name || name === '.' || name === '..') {
      continue
    }

    try {
      const resolved = new URL(rawHref, baseDirUrl)
      if (isDir && !resolved.pathname.endsWith('/')) {
        resolved.pathname += '/'
      }
      const url = resolved.href
      if (seen.has(url)) {
        continue
      }
      seen.add(url)
      entries.push({
        name,
        url,
        isDir,
        isMarkdown: !isDir && isMarkdownFile(name),
      })
    } catch {
      // Ignore malformed URLs in directory listing rows.
    }
  }

  if (entries.length > 0) {
    return sortEntries(entries)
  }

  // Fallback for non-Chromium directory listings (e.g. Firefox or simple HTML index).
  const anchorRe = /<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/gi
  while ((match = anchorRe.exec(html)) !== null) {
    const rawHref = match[1]
    const rawLabel = match[2].trim()
    if (
      !rawHref ||
      rawHref === '../' ||
      rawHref === '..' ||
      rawHref === '.' ||
      rawHref.startsWith('?') ||
      rawHref.startsWith('#')
    ) {
      continue
    }

    try {
      const resolved = new URL(rawHref, baseDirUrl)
      const isDir = rawHref.endsWith('/') || resolved.pathname.endsWith('/')
      const cleanName = rawLabel.replace(/\/$/, '')
      if (!cleanName || cleanName === '..' || cleanName === 'Parent Directory') {
        continue
      }
      const url = resolved.href
      if (seen.has(url)) {
        continue
      }
      seen.add(url)
      entries.push({
        name: cleanName,
        url,
        isDir,
        isMarkdown: !isDir && isMarkdownFile(cleanName),
      })
    } catch {
      // Ignore malformed anchor URLs.
    }
  }

  return sortEntries(entries)
}
