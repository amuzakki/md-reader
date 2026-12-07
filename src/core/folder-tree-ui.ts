import {
  type DirEntry,
  getDirName,
  getDirUrl,
  getParentDirUrl,
  normalizeFileUrl,
  parseDirectoryListing,
} from './folder-tree'

const FOLDER_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.75 2.5A1.25 1.25 0 0 0 .5 3.75v8.5c0 .69.56 1.25 1.25 1.25h12.5c.69 0 1.25-.56 1.25-1.25v-6.5c0-.69-.56-1.25-1.25-1.25H7.64l-1.3-1.56A1.25 1.25 0 0 0 5.38 2.5H1.75Z"/></svg>'
const FILE_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.75 1.5A1.25 1.25 0 0 0 2.5 2.75v10.5c0 .69.56 1.25 1.25 1.25h8.5c.69 0 1.25-.56 1.25-1.25V5.56a1.25 1.25 0 0 0-.37-.88L9.32 1.87a1.25 1.25 0 0 0-.88-.37H3.75Zm4.75 1.5 3 3H8.5V3Z"/></svg>'
const CHEVRON_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z"/></svg>'

interface FetchDirResponse {
  ok: boolean
  html?: string
  error?: string
}

function fetchDirectoryEntries(dirUrl: string): Promise<DirEntry[]> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { action: 'fetchDir', data: { url: dirUrl } },
      (res: FetchDirResponse) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message))
          return
        }
        if (!res || !res.ok) {
          reject(new Error(res?.error || 'Unable to read directory.'))
          return
        }
        resolve(parseDirectoryListing(res.html || '', dirUrl))
      },
    )
  })
}

export class FolderTreeUI {
  private container: HTMLElement
  private currentFileUrl: string
  private rootDirUrl: string | null
  private expandedDirs = new Set<string>()
  private listWrap: HTMLElement
  private upBtn: HTMLButtonElement
  private pathLabel: HTMLElement

  constructor(container: HTMLElement, currentFileUrl: string) {
    this.container = container
    this.currentFileUrl = normalizeFileUrl(currentFileUrl)
    this.rootDirUrl = getDirUrl(this.currentFileUrl)

    const header = document.createElement('div')
    header.className = 'md-reader__tree-header'

    this.upBtn = document.createElement('button')
    this.upBtn.type = 'button'
    this.upBtn.className = 'md-reader__tree-action'
    this.upBtn.title = 'Parent folder'
    this.upBtn.textContent = '↑'
    this.upBtn.addEventListener('click', () => this.goUp())

    this.pathLabel = document.createElement('span')
    this.pathLabel.className = 'md-reader__tree-root'

    const refreshBtn = document.createElement('button')
    refreshBtn.type = 'button'
    refreshBtn.className = 'md-reader__tree-action'
    refreshBtn.title = 'Refresh folder'
    refreshBtn.textContent = '↻'
    refreshBtn.addEventListener('click', () => this.loadRoot())

    header.append(this.upBtn, this.pathLabel, refreshBtn)

    this.listWrap = document.createElement('div')
    this.listWrap.className = 'md-reader__tree-body'

    this.container.append(header, this.listWrap)
    this.loadRoot()
  }

  private goUp() {
    if (!this.rootDirUrl) return
    const parent = getParentDirUrl(this.rootDirUrl)
    if (!parent) return
    this.expandedDirs.add(this.rootDirUrl)
    this.rootDirUrl = parent
    this.loadRoot()
  }

  private async loadRoot() {
    if (!this.rootDirUrl) {
      this.renderMessage('Folder view is only available for local file:// URLs.')
      return
    }

    this.pathLabel.textContent = getDirName(this.rootDirUrl)
    this.pathLabel.title = decodeURIComponent(this.rootDirUrl)
    this.upBtn.disabled = getParentDirUrl(this.rootDirUrl) === null
    this.renderMessage('Loading...')

    try {
      const entries = await fetchDirectoryEntries(this.rootDirUrl)
      this.listWrap.innerHTML = ''
      if (entries.length === 0) {
        this.renderMessage('Folder is empty.')
        return
      }
      const ul = this.renderEntries(entries)
      this.listWrap.appendChild(ul)

      const active = this.listWrap.querySelector('.md-reader__tree-item--active')
      if (active instanceof HTMLElement) {
        active.scrollIntoView({ block: 'nearest' })
      }
    } catch {
      this.renderMessage(
        'Cannot read local folder. Enable "Allow access to file URLs" in extension settings.',
      )
    }
  }

  private renderMessage(text: string) {
    this.listWrap.innerHTML = ''
    const p = document.createElement('p')
    p.className = 'md-reader__tree-message'
    p.textContent = text
    this.listWrap.appendChild(p)
  }

  private renderEntries(entries: DirEntry[]): HTMLUListElement {
    const ul = document.createElement('ul')
    ul.className = 'md-reader__tree-list'

    for (const entry of entries) {
      const li = document.createElement('li')
      li.className = 'md-reader__tree-node'

      if (entry.isDir) {
        this.appendDirItem(entry, li)
      } else {
        li.appendChild(this.createFileItem(entry))
      }
      ul.appendChild(li)
    }

    return ul
  }

  private appendDirItem(entry: DirEntry, li: HTMLLIElement): void {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'md-reader__tree-item md-reader__tree-dir'
    btn.title = entry.name

    const chevron = document.createElement('span')
    chevron.className = 'md-reader__tree-chevron'
    chevron.innerHTML = CHEVRON_ICON

    const icon = document.createElement('span')
    icon.className = 'md-reader__tree-icon'
    icon.innerHTML = FOLDER_ICON

    const label = document.createElement('span')
    label.className = 'md-reader__tree-label'
    label.textContent = entry.name

    btn.append(chevron, icon, label)
    li.appendChild(btn)

    let childWrap: HTMLElement | null = null
    let loaded = false
    let loading = false

    const setExpanded = async (open: boolean) => {
      li.classList.toggle('is-open', open)
      if (!open) {
        this.expandedDirs.delete(entry.url)
        if (childWrap) childWrap.hidden = true
        return
      }

      this.expandedDirs.add(entry.url)
      if (!childWrap) {
        childWrap = document.createElement('div')
        childWrap.className = 'md-reader__tree-children'
        li.appendChild(childWrap)
      }
      childWrap.hidden = false

      if (loaded || loading) return
      loading = true
      childWrap.innerHTML = ''
      const loadingEl = document.createElement('p')
      loadingEl.className = 'md-reader__tree-message'
      loadingEl.textContent = 'Loading...'
      childWrap.appendChild(loadingEl)

      try {
        const subEntries = await fetchDirectoryEntries(entry.url)
        childWrap.innerHTML = ''
        if (subEntries.length === 0) {
          const empty = document.createElement('p')
          empty.className = 'md-reader__tree-message'
          empty.textContent = 'Empty'
          childWrap.appendChild(empty)
        } else {
          childWrap.appendChild(this.renderEntries(subEntries))
          const active = childWrap.querySelector('.md-reader__tree-item--active')
          if (active instanceof HTMLElement) {
            active.scrollIntoView({ block: 'nearest' })
          }
        }
        loaded = true
      } catch {
        childWrap.innerHTML = ''
        const err = document.createElement('p')
        err.className = 'md-reader__tree-message'
        err.textContent = 'Failed to load'
        childWrap.appendChild(err)
      } finally {
        loading = false
      }
    }

    btn.addEventListener('click', () => {
      setExpanded(!li.classList.contains('is-open'))
    })

    if (this.expandedDirs.has(entry.url)) {
      void setExpanded(true)
    }
  }

  private createFileItem(entry: DirEntry): HTMLElement {
    const isActive = normalizeFileUrl(entry.url) === this.currentFileUrl

    if (entry.isMarkdown) {
      const a = document.createElement('a')
      a.className = 'md-reader__tree-item md-reader__tree-file'
      if (isActive) {
        a.classList.add('md-reader__tree-item--active')
      }
      a.href = entry.url
      a.title = entry.name

      const spacer = document.createElement('span')
      spacer.className = 'md-reader__tree-chevron md-reader__tree-chevron--empty'

      const icon = document.createElement('span')
      icon.className = 'md-reader__tree-icon'
      icon.innerHTML = FILE_ICON

      const label = document.createElement('span')
      label.className = 'md-reader__tree-label'
      label.textContent = entry.name

      a.append(spacer, icon, label)
      return a
    }

    const span = document.createElement('span')
    span.className =
      'md-reader__tree-item md-reader__tree-file md-reader__tree-file--other'
    span.title = entry.name

    const spacer = document.createElement('span')
    spacer.className = 'md-reader__tree-chevron md-reader__tree-chevron--empty'

    const icon = document.createElement('span')
    icon.className = 'md-reader__tree-icon'
    icon.innerHTML = FILE_ICON

    const label = document.createElement('span')
    label.className = 'md-reader__tree-label'
    label.textContent = entry.name

    span.append(spacer, icon, label)
    return span
  }
}
