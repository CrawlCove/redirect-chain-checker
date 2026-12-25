/** Text of a list file. Excel's "Unicode Text" and Windows PowerShell's `>` write UTF-16. */
export declare function decodeList(bytes: Uint8Array): string;
/**
 * The addresses in a list file: one per line, or a CSV file, where the first
 * column of addresses is read (the old URL of a redirect map). A comma may be
 * part of an address, so a line is split only when the file shows it is a table:
 * tabs, a heading row, or a second column of addresses or status codes.
 */
export declare function readList(text: string): string[];
