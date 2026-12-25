import { startUrl } from './address.js';
/** Text of a list file. Excel's "Unicode Text" and Windows PowerShell's `>` write UTF-16. */
export function decodeList(bytes) {
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    return new TextDecoder(encoding).decode(bytes);
}
/** One line of a CSV file as cells: quoted cells, doubled quotes. */
function cells(line, delimiter) {
    const out = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quoted) {
            if (c !== '"')
                cell += c;
            else if (line[i + 1] === '"')
                cell += line[++i];
            else
                quoted = false;
        }
        else if (c === '"' && cell === '')
            quoted = true;
        else if (c === delimiter) {
            out.push(cell.trim());
            cell = '';
        }
        else
            cell += c;
    }
    out.push(cell.trim());
    return out;
}
const isAddress = (s) => {
    try {
        startUrl(s);
        return true;
    }
    catch {
        return false;
    }
};
const HEADING = /^(?:urls?|address(?:es)?|source(?: url)?|from|old(?: url)?|links?|pages?)$/i;
/**
 * The addresses in a list file: one per line, or a CSV file, where the first
 * column of addresses is read (the old URL of a redirect map). A comma may be
 * part of an address, so a line is split only when the file shows it is a table:
 * tabs, a heading row, or a second column of addresses or status codes.
 */
export function readList(text) {
    const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r\n|\r|\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'));
    if (lines.length === 0)
        return [];
    for (const delimiter of ['\t', ',', ';']) {
        let rows = lines.map((l) => cells(l, delimiter));
        if (!rows.some((r) => r.length > 1))
            continue;
        // Older Screaming Frog exports print "Internal - All" above the headings.
        if (rows.length > 1 && !rows[0].some(isAddress) && rows[0].filter((c) => c !== '').length === 1 && rows[1].length > 1 && !rows[1].some(isAddress))
            rows = rows.slice(1);
        const heading = rows[0].length > 1 && !rows[0].some(isAddress);
        const body = heading ? rows.slice(1) : rows;
        const second = body.every((r) => r.length > 1 && (/^\d{3}$/.test(r[1]) || /^(?:https?:\/\/|\/)/i.test(r[1])));
        if (delimiter !== '\t' && !heading && !(body.length > 0 && second))
            continue;
        if (heading && body.length === 0)
            return [];
        const width = Math.max(...rows.map((r) => r.length));
        for (let i = 0; i < width; i++) {
            const column = body.map((r) => r[i] ?? '').filter((v) => v !== '');
            if (column.some(isAddress))
                return column;
        }
    }
    return HEADING.test(lines[0]) ? lines.slice(1) : lines;
}
