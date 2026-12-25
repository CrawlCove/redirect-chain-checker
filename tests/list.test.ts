import { describe, expect, it } from 'vitest'
import { decodeList, readList } from '../src/list.js'

const A = 'https://a.test/'
const B = 'https://b.test/x'

describe('reading a list file', () => {
  it.each([
    ['one per line, comments and blanks', `# mine\r\n${A}\r\n\r\n${B}\r\n`, [A, B]],
    ['old Mac line ends', `${A}\r${B}`, [A, B]],
    ['bare domains', 'example.com\nexample.org/a', ['example.com', 'example.org/a']],
    ['a heading over one column', `URL\n${A}\n${B}`, [A, B]],
    ['a crawl export', `"Address","Status Code","Title 1"\n"${A}","200","Tea, coffee"\n"${B}","301",""`, [A, B]],
    ['addresses in the second column', `Status,URL\n200,${A}\n404,${B}`, [A, B]],
    ['a redirect map without headings', `${A},${B}\n${B},${A}`, [A, B]],
    ['address and status without headings', `${A},200\n${B},404`, [A, B]],
    ['semicolons', `Adresse;Code HTTP\n${A};200\n${B};200`, [A, B]],
    ['cells copied from a spreadsheet', `${A}\tok\n${B}\t`, [A, B]],
    ['commas that belong to the address', 'https://a.test/x,y\nhttps://a.test/z,w', ['https://a.test/x,y', 'https://a.test/z,w']],
    ['a quoted address with a comma in it', `URL,Clicks\n"https://a.test/x,y",12`, ['https://a.test/x,y']],
    ['a title line above the headings', `"Internal - All"\n"Address","Status Code"\n"${A}","200"`, [A]],
    ['headings and no rows', '"Address","Status Code"', []],
    ['nothing in it', '\n# only a comment\n', []]
  ])('%s', (_name, text, urls) => {
    expect(readList(text)).toEqual(urls)
  })

  it('reads UTF-8 with a mark at the start, and UTF-16', () => {
    for (const bytes of [Buffer.from(`\uFEFF${A}\n`), Buffer.from(`\uFEFF${A}\n`, 'utf16le')]) expect(readList(decodeList(bytes))).toEqual([A])
  })
})
