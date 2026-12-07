function updateStickyHeaders(content: HTMLElement | null) {
  if (!content) return

  const tables = content.querySelectorAll('table')
  const updates: Array<{ thead: HTMLElement; offset: number }> = []

  tables.forEach(table => {
    const thead = table.tHead
    if (!thead) return

    const tableRect = table.getBoundingClientRect()
    const theadRect = thead.getBoundingClientRect()
    if (tableRect.height <= theadRect.height) {
      updates.push({ thead, offset: 0 })
      return
    }

    const maxOffset = Math.max(0, tableRect.height - theadRect.height)
    const offset =
      tableRect.top < 0 ? Math.min(-tableRect.top, maxOffset) : 0
    updates.push({ thead, offset })
  })

  for (const { thead, offset } of updates) {
    if (offset > 0) {
      thead.style.transform = `translateY(${offset}px)`
      thead.classList.add('is-sticky')
    } else {
      thead.style.transform = ''
      thead.classList.remove('is-sticky')
    }
  }
}

export default function StickyTablePlugin({ event }) {
  let content: HTMLElement | null = null
  let rafId = 0

  const scheduleUpdate = () => {
    if (rafId) return
    rafId = requestAnimationFrame(() => {
      rafId = 0
      updateStickyHeaders(content)
    })
  }

  event.on('contentRendered', (rendered: HTMLElement) => {
    content = rendered
    scheduleUpdate()
  })

  window.addEventListener('scroll', scheduleUpdate, { passive: true })
  window.addEventListener('resize', scheduleUpdate, { passive: true })
}
