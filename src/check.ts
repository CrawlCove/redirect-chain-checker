
/**
 * Node's fetch sends `accept-language: *` when nothing is set, and some sites
 * cannot read it: rhs.org.uk answered 404 on every page, mozilla.org a redirect.
 * Search engines send no such header. fetch cannot leave it out, but it can be empty.
 */
const NO_LANGUAGE = ''
/**
 * Follow a URL's redirects one hop at a time (so every hop is observable) and
 * analyse the chain. Network in `followRedirects`, pure analysis in `analyse`.
 */

export interface Hop {
  url: string
  status: number
  /** Resolved absolute Location, or null when the hop was not a redirect. */
  location: string | null
  latencyMs: number
}

export type FindingCode =
  | 'chain'
  | 'loop'
  | 'too-many-hops'
  | 'https-to-http'
  | 'http-to-https'
  | 'temporary-redirect'
  | 'meta-refresh'
  | 'redirect-to-error'
  | 'fetch-error'

export interface Finding {
  code: FindingCode
  message: string
}

export interface RedirectReport {
  url: string
  hops: Hop[]
  finalUrl: string
  /** Status of the last response, or null when a request failed. */
  finalStatus: number | null
  fetchError: string | null
  /** Number of redirects followed (hops with a Location). */
  redirectCount: number
  findings: Finding[]
}

export interface FollowOptions {
  maxHops: number
  timeoutMs: number
  userAgent: string
  /** Injected for tests. */
  fetch?: typeof fetch
}

export const DEFAULT_FOLLOW_OPTIONS: FollowOptions = {
  maxHops: 10,
  timeoutMs: 10_000,
  userAgent: 'crawlcove-redirect-chain-checker/1.0 (+https://github.com/CrawlCove/redirect-chain-checker)'
}

export const ALL_FINDING_CODES: readonly FindingCode[] = [
  'chain',
  'loop',
  'too-many-hops',
  'https-to-http',
  'http-to-https',
  'temporary-redirect',
  'meta-refresh',
  'redirect-to-error',
  'fetch-error'
]

/** Findings that fail a CI run unless --fail-on says otherwise. http-to-https and temporary-redirect are advisories. */
export const DEFAULT_FAIL_ON: readonly FindingCode[] = ['chain', 'loop', 'too-many-hops', 'https-to-http', 'meta-refresh', 'redirect-to-error', 'fetch-error']

interface Followed {
  hops: Hop[]
  finalStatus: number | null
  fetchError: string | null
  /** First 4 KB of a final 200 HTML body, for the meta-refresh check. */
  bodyHead: string | null
  loopAt: string | null
  tooManyHops: boolean
}

export async function followRedirects(url: string, opts: FollowOptions = DEFAULT_FOLLOW_OPTIONS): Promise<Followed> {
  const doFetch = opts.fetch ?? fetch
  const hops: Hop[] = []
  const seen = new Set<string>()
  let current = url

  for (;;) {
    if (seen.has(current)) return { hops, finalStatus: hops[hops.length - 1]?.status ?? null, fetchError: null, bodyHead: null, loopAt: current, tooManyHops: false }
    seen.add(current)
    if (hops.length > opts.maxHops) return { hops, finalStatus: hops[hops.length - 1]?.status ?? null, fetchError: null, bodyHead: null, loopAt: null, tooManyHops: true }

    const started = Date.now()
    let res: Response
    try {
      const controller = new AbortController()
      // Not cleared once the headers are in, so a body that stalls is given up on too.
      setTimeout(() => controller.abort(), opts.timeoutMs).unref()
      res = await doFetch(current, { redirect: 'manual', headers: { 'user-agent': opts.userAgent, 'accept-language': NO_LANGUAGE }, signal: controller.signal })
    } catch (err) {
      const name = err instanceof Error ? err.name : String(err)
      return { hops, finalStatus: null, fetchError: name === 'AbortError' ? 'TIMEOUT' : (err as Error).message || name, bodyHead: null, loopAt: null, tooManyHops: false }
    }
    const latencyMs = Date.now() - started
    const rawLocation = res.headers.get('location')
    const isRedirect = res.status >= 300 && res.status < 400 && rawLocation !== null
    let location: string | null = null
    if (isRedirect) {
      try {
        location = new URL(rawLocation as string, current).toString()
      } catch {
        location = null
      }
    }
    hops.push({ url: current, status: res.status, location, latencyMs })
    if (location === null) {
      const type = res.headers.get('content-type') ?? ''
      let bodyHead: string | null = null
      if (res.status === 200 && /text\/html/i.test(type)) {
        try {
          bodyHead = (await res.text()).slice(0, 262_144)
        } catch {
          bodyHead = null
        }
      } else {
        try {
          await res.body?.cancel()
        } catch {
          /* ignore */
        }
      }
      return { hops, finalStatus: res.status, fetchError: null, bodyHead, loopAt: null, tooManyHops: false }
    }
    // Never leave a body unread: undici throws outside any promise when the host then hangs up.
    await res.body?.cancel().catch(() => {})
    current = location
  }
}

/**
 * A refresh's `content`, by the HTML standard's "shared declarative refresh steps":
 * `0;url=/x`, `0, /x` and `.5 URL='/x'` all move, `url=/x` without a number does
 * nothing, and `300` on its own is a reload.
 */
export function parseRefresh(content: string): { seconds: number; to: string } | null {
  const m = /^[ \t\n\f\r]*(?:(\d+)[\d.]*|\.[\d.]*)(?=[ \t\n\f\r;,])[ \t\n\f\r]*[;,]?[ \t\n\f\r]*(?:url[ \t\n\f\r]*=[ \t\n\f\r]*)?([\s\S]*)$/i.exec(content)
  if (m === null) return null
  let to = m[2]
  if (to[0] === '"' || to[0] === "'") to = to.slice(1).split(to[0])[0]
  to = to.trim()
  return to === '' || /^javascript:/i.test(to) ? null : { seconds: Number(m[1] ?? 0), to }
}

/** The first meta refresh that goes somewhere; not one in a comment, a script or a <noscript>. */
function metaRefresh(html: string): { seconds: number; to: string } | null {
  const live = html.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|noscript|template)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, '')
  const attr = (tag: string, name: string): string => {
    const m = new RegExp(`[\\s"'/]${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag)
    return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').replace(/&amp;|&#0*38;/gi, '&').replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'")
  }
  for (const tag of live.match(/<meta\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi) ?? []) {
    if (attr(tag, 'http-equiv').trim().toLowerCase() !== 'refresh') continue
    const found = parseRefresh(attr(tag, 'content'))
    if (found !== null) return found
  }
  return null
}

/** Pure: derive findings from what followRedirects observed. */
export function analyse(url: string, f: Followed): RedirectReport {
  const findings: Finding[] = []
  const redirects = f.hops.filter((h) => h.location !== null)
  const finalUrl = f.hops.length > 0 ? f.hops[f.hops.length - 1].location ?? f.hops[f.hops.length - 1].url : url

  if (f.fetchError) findings.push({ code: 'fetch-error', message: `${f.hops.length > 0 ? finalUrl : url} could not be fetched: ${f.fetchError}` })
  if (f.loopAt) findings.push({ code: 'loop', message: `redirect loop: ${f.loopAt} was reached twice` })
  if (f.tooManyHops) findings.push({ code: 'too-many-hops', message: `gave up after ${redirects.length} redirects` })
  if (redirects.length >= 2 && !f.loopAt && !f.tooManyHops)
    findings.push({ code: 'chain', message: `${redirects.length} redirects in a row — point ${url} straight at ${finalUrl}` })

  for (const h of redirects) {
    const from = safeUrl(h.url)
    const to = safeUrl(h.location as string)
    if (from && to) {
      if (from.protocol === 'https:' && to.protocol === 'http:') findings.push({ code: 'https-to-http', message: `${h.url} downgrades to HTTP (${h.location})` })
      if (from.protocol === 'http:' && to.protocol === 'https:' && h.url === url)
        findings.push({ code: 'http-to-https', message: `${url} is reached over HTTP first; link to ${h.location} directly` })
    }
    if (h.status === 302 || h.status === 307)
      findings.push({ code: 'temporary-redirect', message: `${h.url} uses a temporary ${h.status}; use 301/308 if the move is permanent` })
  }

  if (f.finalStatus !== null && f.finalStatus >= 400 && redirects.length > 0)
    findings.push({ code: 'redirect-to-error', message: `the chain ends at ${finalUrl} with HTTP ${f.finalStatus}` })

  if (f.bodyHead) {
    const m = metaRefresh(f.bodyHead)
    const target = m === null ? null : safeUrl(m.to, finalUrl)
    if (m !== null && target?.href.split('#')[0] !== finalUrl.split('#')[0])
      findings.push({
        code: 'meta-refresh',
        message: `${finalUrl} redirects again with a meta refresh (${m.seconds}s → ${m.to}); Google reads ${m.seconds === 0 ? 'an instant one as permanent' : 'a delayed one as temporary'}, a 301 from the server does it in one step`
      })
  }

  return { url, hops: f.hops, finalUrl, finalStatus: f.finalStatus, fetchError: f.fetchError, redirectCount: redirects.length, findings }
}

function safeUrl(u: string, base?: string): URL | null {
  try {
    return new URL(u, base)
  } catch {
    return null
  }
}

/** Follow + analyse in one call. */
export async function checkRedirects(url: string, opts: FollowOptions = DEFAULT_FOLLOW_OPTIONS): Promise<RedirectReport> {
  return analyse(url, await followRedirects(url, opts))
}
