# Changelog

## 1.1.2 (2026-12-28)

- No language is asked for. Node adds `accept-language: *` to every request, and some sites cannot read it:
  rhs.org.uk answers that with 404 on every page.

## 1.1.1 (2026-12-26)

- A meta refresh is read as a browser reads it: `content` before `http-equiv`, a quoted
  address, `0.5;url=`, `0, /page` and one further down the head are found. One in a comment,
  a script or a `<noscript>`, and a page that only reloads itself, are not reported.
- The message says what Google does with it: an instant refresh counts as permanent, a
  delayed one as temporary.

## 1.1.0 (2026-12-25)

- `--file` reads CSV files, taking the first column of addresses: a crawl export,
  a redirect map, a Search Console export. A line such as `https://example.com/,200`
  was requested whole, answered 404 and printed "no findings".
- UTF-16 files (Excel's "Unicode Text", PowerShell's `>`) are read, and a heading
  line such as `URL` is skipped.
- A missing or empty file says so in one line and exits with code 2.

## 1.0.2 (2026-12-25)

- `localhost:3000` and private addresses without a scheme are tried over http.
  They were tried over https, which a development server rarely has.
- An address in quotes or <angle brackets>, or with a slip in `https://`, is read.

## 1.0.1 (2026-12-24)

- No longer stops with `ERR_ASSERTION` when a redirect carries a large page and
  the host then closes the connection.
- `--timeout` covers the final page as well as its headers, so a server that
  stalls half way can no longer hang the check.

## 1.0.0 — 2026-09-29

Initial release.

- `redirect-chain-checker <url...>` / `--file urls.txt`: follows every hop
  manually so each status, Location and latency is shown.
- Findings: `chain` (2+ redirects, with the direct target spelled out),
  `loop`, `too-many-hops`, `https-to-http`, `http-to-https`,
  `temporary-redirect` (302/307), `meta-refresh` on the final page,
  `redirect-to-error`, `fetch-error`.
- `--fail-on` picks which findings set exit code 1 (default: everything
  except the two advisories `http-to-https` and `temporary-redirect`);
  `--json` for scripts.
