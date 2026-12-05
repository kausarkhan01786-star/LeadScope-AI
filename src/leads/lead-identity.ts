const trackingParameters = /^(?:utm_.+|fbclid|gclid|dclid|mc_cid|mc_eid|_ga|_gl)$/i

export function createLeadIdentityKey(
  platform: string,
  sourceUrl: string,
  originalUrl: string,
): string {
  let source: URL
  let target: URL

  try {
    source = new URL(sourceUrl)
    target = new URL(originalUrl)
  } catch {
    throw new Error('Lead source and profile URLs must be valid absolute URLs.')
  }

  const normalizedPlatform = platform.trim().toLowerCase()
  if (
    source.protocol !== 'https:'
    || source.username
    || source.password
    || !source.hostname
    || normalizedPlatform !== source.hostname.toLowerCase()
  ) {
    throw new Error('Lead platform must match its credential-free HTTPS source hostname.')
  }

  if (
    (target.protocol !== 'https:' && target.protocol !== 'http:')
    || target.username
    || target.password
    || !target.hostname
  ) {
    throw new Error('Lead profile URLs must be credential-free HTTP(S) URLs.')
  }

  target.hash = ''
  for (const key of [...target.searchParams.keys()]) {
    if (trackingParameters.test(key)) {
      target.searchParams.delete(key)
    }
  }
  target.searchParams.sort()

  return `${normalizedPlatform}|${target.toString()}`
}
