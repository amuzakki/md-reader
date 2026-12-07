import test from 'node:test'
import assert from 'node:assert/strict'

const loadFolderTree = () => import('../src/core/folder-tree.ts')

test('computes directory and parent URLs for local file:// paths', async () => {
  const { getDirUrl, getParentDirUrl, getDirName } = await loadFolderTree()

  const dir = getDirUrl('file:///home/user/docs/test-case.md?raw=1#sec')
  assert.equal(dir, 'file:///home/user/docs/')
  assert.equal(getDirName(dir), 'docs')
  assert.equal(getParentDirUrl(dir), 'file:///home/user/')
  assert.equal(getParentDirUrl('file:///'), null)
  assert.equal(getDirUrl('https://example.com/readme.md'), null)
})

test('parses Chromium addRow directory listings and sorts folders before files', async () => {
  const { parseDirectoryListing } = await loadFolderTree()
  const html = `
    <script>start("/home/user/zycas/");</script>
    <script>addRow("..","..",1,0,"0 B",0,"");</script>
    <script>addRow("zebra.md","zebra.md",0,120,"120 B",0,"");</script>
    <script>addRow("docs","docs/",1,0,"0 B",0,"");</script>
    <script>addRow("notes.txt","notes.txt",0,50,"50 B",0,"");</script>
    <script>addRow("alpha.MDX","alpha.MDX",0,80,"80 B",0,"");</script>
    <script>addRow(".git",".git/",1,0,"0 B",0,"");</script>
  `

  const entries = parseDirectoryListing(html, 'file:///home/user/zycas/')
  assert.deepEqual(
    entries.map(e => ({
      name: e.name,
      isDir: e.isDir,
      isMarkdown: e.isMarkdown,
      url: e.url,
    })),
    [
      {
        name: '.git',
        isDir: true,
        isMarkdown: false,
        url: 'file:///home/user/zycas/.git/',
      },
      {
        name: 'docs',
        isDir: true,
        isMarkdown: false,
        url: 'file:///home/user/zycas/docs/',
      },
      {
        name: 'alpha.MDX',
        isDir: false,
        isMarkdown: true,
        url: 'file:///home/user/zycas/alpha.MDX',
      },
      {
        name: 'notes.txt',
        isDir: false,
        isMarkdown: false,
        url: 'file:///home/user/zycas/notes.txt',
      },
      {
        name: 'zebra.md',
        isDir: false,
        isMarkdown: true,
        url: 'file:///home/user/zycas/zebra.md',
      },
    ],
  )
})

test('falls back to anchor links when addRow is absent', async () => {
  const { parseDirectoryListing } = await loadFolderTree()
  const html = `
    <a href="../">Parent Directory</a>
    <a href="sub/">sub/</a>
    <a href="readme.markdown">readme.markdown</a>
  `

  const entries = parseDirectoryListing(html, 'file:///home/user/project/')
  assert.deepEqual(
    entries.map(e => [e.name, e.isDir, e.isMarkdown]),
    [
      ['sub', true, false],
      ['readme.markdown', false, true],
    ],
  )
})
