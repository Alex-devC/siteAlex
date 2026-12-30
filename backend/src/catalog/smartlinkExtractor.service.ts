import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import {AppError} from '../middlewares/errorHandler.js';

export interface PlatformRule {
  slug: string;
  name: string;
  category: string;
  sortOrder: number;
  serviceAliases: readonly string[];
  hostPatterns: readonly RegExp[];
  excludeHostPatterns?: readonly RegExp[];
}

/**
 * Catálogo canônico de regras de reconhecimento para as plataformas suportadas.
 * Reutiliza slugs compatíveis com `SEED_EXTERNAL_PLATFORMS` para evitar duplicações.
 */
export const SUPPORTED_PLATFORM_RULES: readonly PlatformRule[] = [
  {
    slug: 'spotify',
    name: 'Spotify',
    category: 'STREAMING',
    sortOrder: 1,
    serviceAliases: ['spotify', 'spotifyalbum', 'spotifytrack'],
    hostPatterns: [/(^|\.)open\.spotify\.com$/i, /(^|\.)play\.spotify\.com$/i, /(^|\.)spotify\.link$/i],
  },
  {
    slug: 'apple-music',
    name: 'Apple Music',
    category: 'STREAMING',
    sortOrder: 2,
    serviceAliases: ['applemusic', 'apple-music', 'apple_music', 'apple music'],
    hostPatterns: [/(^|\.)music\.apple\.com$/i],
  },
  {
    slug: 'itunes',
    name: 'iTunes',
    category: 'STORE',
    sortOrder: 8,
    serviceAliases: ['itunes', 'itunesstore', 'itunes-store'],
    hostPatterns: [/(^|\.)itunes\.apple\.com$/i],
  },
  {
    slug: 'amazon-music',
    name: 'Amazon Music',
    category: 'STREAMING',
    sortOrder: 4,
    serviceAliases: ['amazonmusic', 'amazon-music', 'amazon_music', 'amazonmp3', 'amazon'],
    hostPatterns: [/(^|\.)music\.amazon\.[a-z.]+$/i, /(^|\.)amazon\.[a-z.]+\/music/i],
  },
  {
    slug: 'amazon-prime',
    name: 'Amazon Prime',
    category: 'STREAMING',
    sortOrder: 9,
    serviceAliases: ['amazonprime', 'amazonprimemusic', 'amazon-prime', 'amazon_prime', 'primemusic'],
    hostPatterns: [/(^|\.)music\.amazon\.[a-z.]+$/i],
  },
  {
    slug: 'youtube-music',
    name: 'YouTube Music',
    category: 'STREAMING',
    sortOrder: 3,
    serviceAliases: ['youtubemusic', 'youtube-music', 'youtube_music', 'ytmusic'],
    hostPatterns: [/(^|\.)music\.youtube\.com$/i],
  },
  {
    slug: 'youtube',
    name: 'YouTube',
    category: 'VIDEO',
    sortOrder: 10,
    serviceAliases: ['youtube', 'youtubevideo', 'yt'],
    hostPatterns: [/(^|\.)youtube\.com$/i, /^youtu\.be$/i],
    excludeHostPatterns: [/(^|\.)music\.youtube\.com$/i],
  },
  {
    slug: 'deezer',
    name: 'Deezer',
    category: 'STREAMING',
    sortOrder: 5,
    serviceAliases: ['deezer'],
    hostPatterns: [/(^|\.)deezer\.com$/i, /(^|\.)deezer\.page\.link$/i],
  },
  {
    slug: 'tidal',
    name: 'Tidal',
    category: 'STREAMING',
    sortOrder: 6,
    serviceAliases: ['tidal'],
    hostPatterns: [/(^|\.)tidal\.com$/i],
  },
  {
    slug: 'soundcloud',
    name: 'SoundCloud',
    category: 'STREAMING',
    sortOrder: 7,
    serviceAliases: ['soundcloud'],
    hostPatterns: [/(^|\.)soundcloud\.com$/i],
  },
  {
    slug: 'napster',
    name: 'Napster',
    category: 'STREAMING',
    sortOrder: 11,
    serviceAliases: ['napster'],
    hostPatterns: [/(^|\.)napster\.com$/i],
  },
  {
    slug: 'qobuz',
    name: 'Qobuz',
    category: 'STREAMING',
    sortOrder: 12,
    serviceAliases: ['qobuz'],
    hostPatterns: [/(^|\.)qobuz\.com$/i],
  },
  {
    slug: 'boomplay',
    name: 'Boomplay',
    category: 'STREAMING',
    sortOrder: 13,
    serviceAliases: ['boomplay'],
    hostPatterns: [/(^|\.)boomplay\.com$/i],
  },
  {
    slug: 'audiomack',
    name: 'Audiomack',
    category: 'STREAMING',
    sortOrder: 14,
    serviceAliases: ['audiomack'],
    hostPatterns: [/(^|\.)audiomack\.com$/i],
  },
];

const TRACKING_QUERY_PARAMS = new Set([
  'go',
  'src',
  'lid',
  'cid',
  'ct',
  'at',
  'itscg',
  'itsct',
  'sr',
  'ls',
  'app_id',
  'ref',
  'referrer',
  'feature',
  'si',
  'fbclid',
  'gclid',
  'tag',
  'linkcode',
  'creative',
  'creativeasin',
]);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
]);

const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

export interface ExtractedPlatformItem {
  platformSlug: string;
  platformName: string;
  category: string;
  sortOrder: number;
  serviceName: string;
  externalUrl: string;
  source: 'linkfire_tracking' | 'json_ld' | 'next_data' | 'html_anchor';
  rank: number;
}

export interface IgnoredPlatformItem {
  serviceName: string;
  reason: string;
}

export interface SmartlinkExtractionResult {
  sourceUrl: string;
  finalUrl: string;
  redirectCount: number;
  extractionMethod: 'linkfire_tracking' | 'json_ld' | 'next_data' | 'html_anchor' | 'none';
  sourceTitle: string | null;
  distributorName: string | null;
  detectedUpcs: string[];
  requiresJavaScript: boolean;
  warnings: string[];
  ignored: IgnoredPlatformItem[];
  platforms: ExtractedPlatformItem[];
}

export interface FetchedPageResult {
  finalUrl: string;
  statusCode: number;
  contentType: string;
  html: string;
  redirectCount: number;
}

export interface SmartlinkFetcherOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  dnsLookup?: (hostname: string) => Promise<Array<{address: string; family: number}>>;
  /** Injeção apenas para testes automatizados. */
  fetchHtmlOverride?: (url: string) => Promise<FetchedPageResult>;
}

function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let acc = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    acc = (acc << 8) | n;
  }
  return acc >>> 0;
}

function inIpv4Cidr(ipInt: number, base: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isBlockedIpAddress(rawAddress: string): boolean {
  const cleaned = rawAddress.trim().toLowerCase().split('%')[0];
  const version = net.isIP(cleaned);
  if (version === 4) {
    const ipInt = ipv4ToInt(cleaned);
    if (ipInt === null) return true;
    return (
      inIpv4Cidr(ipInt, '0.0.0.0', 8) || // Unspecified / current network
      inIpv4Cidr(ipInt, '10.0.0.0', 8) || // RFC 1918 private
      inIpv4Cidr(ipInt, '100.64.0.0', 10) || // CGNAT
      inIpv4Cidr(ipInt, '127.0.0.0', 8) || // Loopback
      inIpv4Cidr(ipInt, '169.254.0.0', 16) || // Link-local & cloud metadata (169.254.169.254)
      inIpv4Cidr(ipInt, '172.16.0.0', 12) || // RFC 1918 private
      inIpv4Cidr(ipInt, '192.0.0.0', 24) || // IETF protocol assignments
      inIpv4Cidr(ipInt, '192.0.2.0', 24) || // TEST-NET-1
      inIpv4Cidr(ipInt, '192.168.0.0', 16) || // RFC 1918 private
      inIpv4Cidr(ipInt, '198.18.0.0', 15) || // Benchmarking
      inIpv4Cidr(ipInt, '198.51.100.0', 24) || // TEST-NET-2
      inIpv4Cidr(ipInt, '203.0.113.0', 24) || // TEST-NET-3
      inIpv4Cidr(ipInt, '224.0.0.0', 4) || // Multicast
      inIpv4Cidr(ipInt, '240.0.0.0', 4) // Reserved / broadcast
    );
  }

  if (version === 6) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('::ffff:')) {
      const mapped = cleaned.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isBlockedIpAddress(mapped);
      }
      // Hex IPv4-mapped IPv6 (ex.: ::ffff:7f00:1)
      const hexParts = mapped.split(':');
      if (hexParts.length === 2 && hexParts.every((p) => /^[0-9a-f]{1,4}$/.test(p))) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        const reconstructed = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIpAddress(reconstructed);
      }
      return true;
    }
    if (/^fe[89ab][0-9a-f]:/.test(cleaned)) return true; // Link-local fe80::/10
    if (/^f[cd][0-9a-f]{2}:/.test(cleaned)) return true; // Unique local fc00::/7
    if (cleaned.startsWith('ff')) return true; // Multicast ff00::/8
    if (cleaned.startsWith('2001:db8:') || cleaned.startsWith('2001:0db8:')) return true; // Docs
    return false;
  }

  return true;
}

export function validateExternalSmartlinkUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new AppError('Informe uma URL de Smartlink válida (http:// ou https://).', {
      statusCode: 400,
      code: 'INVALID_SMARTLINK_URL',
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError('A URL informada não é válida. Use o formato https://...', {
      statusCode: 400,
      code: 'INVALID_SMARTLINK_URL',
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError('Somente URLs HTTP ou HTTPS são permitidas para extração.', {
      statusCode: 400,
      code: 'UNSUPPORTED_PROTOCOL',
    });
  }

  if (parsed.username || parsed.password) {
    throw new AppError('URLs com credenciais embutidas não são permitidas.', {
      statusCode: 400,
      code: 'INVALID_SMARTLINK_URL',
    });
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!hostname) {
    throw new AppError('A URL informada não possui um domínio válido.', {
      statusCode: 400,
      code: 'INVALID_SMARTLINK_URL',
    });
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.home.arpa') ||
    hostname.endsWith('.svc.cluster.local')
  ) {
    throw new AppError('Este endereço não é permitido por políticas de segurança.', {
      statusCode: 400,
      code: 'BLOCKED_SMARTLINK_HOST',
    });
  }

  // Bloqueia endereços IP numéricos/privados diretos (inclusive IPv4/IPv6 literais).
  if (net.isIP(hostname) !== 0 && isBlockedIpAddress(hostname)) {
    throw new AppError('Este endereço IP não é permitido por políticas de segurança.', {
      statusCode: 400,
      code: 'BLOCKED_SMARTLINK_HOST',
    });
  }

  // Bloqueia formatos numéricos alternativos de IPv4 (ex.: 2130706433, 0x7f000001).
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    throw new AppError('Este formato de endereço não é permitido por políticas de segurança.', {
      statusCode: 400,
      code: 'BLOCKED_SMARTLINK_HOST',
    });
  }

  return parsed;
}

async function resolveAndValidateHost(
  url: URL,
  dnsLookup: (hostname: string) => Promise<Array<{address: string; family: number}>>
): Promise<{address: string; family: number}> {
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (net.isIP(hostname) !== 0) {
    if (isBlockedIpAddress(hostname)) {
      throw new AppError('Este endereço IP não é permitido por políticas de segurança.', {
        statusCode: 400,
        code: 'BLOCKED_SMARTLINK_HOST',
      });
    }
    return {address: hostname, family: net.isIP(hostname)};
  }

  let records: Array<{address: string; family: number}>;
  try {
    records = await dnsLookup(hostname);
  } catch {
    throw new AppError('Não foi possível resolver o domínio do Smartlink informado.', {
      statusCode: 502,
      code: 'SMARTLINK_DNS_ERROR',
    });
  }

  if (!records || records.length === 0) {
    throw new AppError('O domínio do Smartlink não retornou endereços válidos.', {
      statusCode: 502,
      code: 'SMARTLINK_DNS_ERROR',
    });
  }

  for (const record of records) {
    if (isBlockedIpAddress(record.address)) {
      throw new AppError('O domínio informado aponta para um endereço não permitido.', {
        statusCode: 400,
        code: 'BLOCKED_SMARTLINK_HOST',
      });
    }
  }

  return records[0];
}

function defaultDnsLookup(hostname: string): Promise<Array<{address: string; family: number}>> {
  return dns.lookup(hostname, {all: true, verbatim: true});
}

function requestSingleHop(
  url: URL,
  pinnedTarget: {address: string; family: number},
  timeoutMs: number,
  maxBytes: number
): Promise<{statusCode: number; headers: http.IncomingHttpHeaders; body: string}> {
  return new Promise((resolve, reject) => {
    const isHttps = url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const rawHost = url.hostname.replace(/^\[|\]$/g, '');
    const defaultPort = isHttps ? 443 : 80;
    const port = url.port ? Number(url.port) : defaultPort;

    let settled = false;
    const fail = (err: AppError) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: rawHost,
        port,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        timeout: timeoutMs,
        servername: net.isIP(rawHost) === 0 ? rawHost : undefined,
        lookup: (_hostname, options, callback) => {
          if (options && typeof options === 'object' && options.all) {
            (callback as unknown as (err: Error | null, addresses: Array<{address: string; family: number}>) => void)(
              null,
              [{address: pinnedTarget.address, family: pinnedTarget.family}]
            );
            return;
          }
          callback(null, pinnedTarget.address, pinnedTarget.family);
        },
        headers: {
          Host: url.host,
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
          'Accept-Encoding': 'identity',
          Connection: 'close',
        },
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        if (statusCode >= 300 && statusCode < 400) {
          res.resume();
          if (settled) return;
          settled = true;
          resolve({statusCode, headers: res.headers, body: ''});
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > maxBytes) {
            res.destroy();
            req.destroy();
            fail(
              new AppError('A página do Smartlink excedeu o limite máximo de tamanho permitido.', {
                statusCode: 502,
                code: 'SMARTLINK_RESPONSE_TOO_LARGE',
              })
            );
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => {
          if (settled) return;
          settled = true;
          resolve({
            statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });

        res.on('error', () => {
          fail(
            new AppError('A conexão com o Smartlink foi interrompida antes da conclusão.', {
              statusCode: 502,
              code: 'SMARTLINK_FETCH_ERROR',
            })
          );
        });
      }
    );

    const timer = setTimeout(() => {
      req.destroy();
      fail(
        new AppError('Tempo limite esgotado ao acessar o Smartlink.', {
          statusCode: 504,
          code: 'SMARTLINK_TIMEOUT',
        })
      );
    }, timeoutMs);

    req.on('close', () => clearTimeout(timer));
    req.on('timeout', () => {
      req.destroy();
      fail(
        new AppError('Tempo limite esgotado ao acessar o Smartlink.', {
          statusCode: 504,
          code: 'SMARTLINK_TIMEOUT',
        })
      );
    });
    req.on('error', () => {
      clearTimeout(timer);
      fail(
        new AppError('Não foi possível conectar ao endereço do Smartlink informado.', {
          statusCode: 502,
          code: 'SMARTLINK_FETCH_ERROR',
        })
      );
    });

    req.end();
  });
}

export async function fetchSmartlinkHtmlSafely(
  rawUrl: string,
  options: SmartlinkFetcherOptions = {}
): Promise<FetchedPageResult> {
  if (options.fetchHtmlOverride) {
    // Ainda valida a URL inicial para que testes maliciosos sejam rejeitados igual ao fluxo real.
    validateExternalSmartlinkUrl(rawUrl);
    return options.fetchHtmlOverride(rawUrl);
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const dnsLookup = options.dnsLookup ?? defaultDnsLookup;

  let currentUrl = validateExternalSmartlinkUrl(rawUrl);
  let redirectCount = 0;

  while (true) {
    const pinnedTarget = await resolveAndValidateHost(currentUrl, dnsLookup);
    const response = await requestSingleHop(currentUrl, pinnedTarget, timeoutMs, maxBytes);

    if (response.statusCode >= 300 && response.statusCode < 400) {
      const locationHeader = response.headers.location;
      const location = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;
      if (!location) {
        throw new AppError('O Smartlink retornou um redirecionamento inválido sem destino.', {
          statusCode: 502,
          code: 'SMARTLINK_INVALID_REDIRECT',
        });
      }
      redirectCount += 1;
      if (redirectCount > maxRedirects) {
        throw new AppError('O Smartlink excedeu o número máximo de redirecionamentos permitidos.', {
          statusCode: 502,
          code: 'SMARTLINK_TOO_MANY_REDIRECTS',
        });
      }
      const nextUrlRaw = new URL(location, currentUrl).toString();
      currentUrl = validateExternalSmartlinkUrl(nextUrlRaw);
      continue;
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new AppError(
        `O Smartlink respondeu com erro HTTP ${response.statusCode}. Verifique se o link está ativo.`,
        {
          statusCode: 502,
          code: 'SMARTLINK_HTTP_ERROR',
        }
      );
    }

    const ctRaw = response.headers['content-type'];
    const contentType = (Array.isArray(ctRaw) ? ctRaw[0] : ctRaw ?? '').toLowerCase();
    if (contentType && !contentType.includes('text/html') && !contentType.includes('xhtml')) {
      throw new AppError('O endereço informado não retornou uma página HTML de Smartlink.', {
        statusCode: 400,
        code: 'SMARTLINK_INVALID_CONTENT_TYPE',
      });
    }

    return {
      finalUrl: currentUrl.toString(),
      statusCode: response.statusCode,
      contentType,
      html: response.body,
      redirectCount,
    };
  }
}

export function isNonDestinationUrl(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  const pathLower = url.pathname.toLowerCase();
  if (host === 'accounts.google.com' || pathLower.includes('/o/oauth2')) {
    return 'Link de autenticação/pré-save OAuth não é uma URL pública da plataforma.';
  }
  if (pathLower.includes('/~/prerelease') || pathLower.includes('/prerelease/')) {
    return 'Link de pré-save/pré-lançamento ignorado.';
  }
  if (host.endsWith('.lnk.to') || host === 'lnk.to' || host.endsWith('linkfire.com')) {
    return 'Link interno do agregador ignorado.';
  }
  return null;
}

export function cleanPlatformDestinationUrl(rawUrl: string): string | null {
  const decoded = decodeHtmlEntities(rawUrl.trim());
  let parsed: URL;
  try {
    parsed = new URL(decoded);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  for (const key of [...parsed.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
      parsed.searchParams.delete(key);
    }
  }
  return parsed.toString();
}

function matchPlatformRule(serviceName: string | null, url: URL): PlatformRule | null {
  const host = url.hostname.toLowerCase();
  const fullTarget = `${host}${url.pathname.toLowerCase()}`;
  const normalizedService = serviceName ? normalizeToken(serviceName) : '';

  // Primeiro tenta combinação explícita de alias + host válido (importante para Amazon Music vs Prime e Apple Music vs iTunes).
  if (normalizedService) {
    for (const rule of SUPPORTED_PLATFORM_RULES) {
      const aliasMatch = rule.serviceAliases.some(
        (alias) => normalizeToken(alias) === normalizedService
      );
      if (!aliasMatch) continue;
      if (rule.excludeHostPatterns?.some((re) => re.test(host))) continue;
      if (rule.hostPatterns.some((re) => re.test(host) || re.test(fullTarget))) {
        return rule;
      }
    }
  }

  // Fallback por domínio exato (nunca confunde music.youtube.com com youtube.com nem amazon-prime sem alias).
  for (const rule of SUPPORTED_PLATFORM_RULES) {
    if (rule.slug === 'amazon-prime') continue;
    if (rule.excludeHostPatterns?.some((re) => re.test(host))) continue;
    if (rule.hostPatterns.some((re) => re.test(host) || re.test(fullTarget))) {
      return rule;
    }
  }

  return null;
}

/**
 * Extrai um objeto JSON/JS balanceado após um marcador (ex.: `window.linkfire.tracking = {`).
 */
function extractBalancedObjectSlice(input: string, openBraceIndex: number): string | null {
  if (openBraceIndex < 0 || input[openBraceIndex] !== '{') return null;
  let depth = 0;
  let inString = false;
  let stringQuote = '';
  let escaped = false;

  for (let i = openBraceIndex; i < input.length; i += 1) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === stringQuote) {
        inString = false;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      stringQuote = ch;
      continue;
    }
    if (ch === '{') depth += 1;
    if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return input.slice(openBraceIndex, i + 1);
      }
    }
  }
  return null;
}

interface LinkfireTrackingService {
  serviceName?: unknown;
  serviceType?: unknown;
  url?: unknown;
  rank?: unknown;
}

interface LinkfireParsedData {
  items: ExtractedPlatformItem[];
  ignored: IgnoredPlatformItem[];
  title: string | null;
  distributorName: string | null;
  upcs: string[];
}

function parseLinkfireTrackingFromHtml(html: string): LinkfireParsedData | null {
  const marker = 'window.linkfire.tracking';
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;

  const paramsKeyIdx = html.indexOf('parameters:', markerIdx);
  if (paramsKeyIdx === -1 || paramsKeyIdx - markerIdx > 300) return null;

  const openBraceIdx = html.indexOf('{', paramsKeyIdx);
  const rawParamsJson = extractBalancedObjectSlice(html, openBraceIdx);
  if (!rawParamsJson) return null;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawParamsJson) as Record<string, unknown>;
  } catch {
    return null;
  }

  const serviceList = Array.isArray(parsed.serviceList)
    ? (parsed.serviceList as LinkfireTrackingService[])
    : [];

  const items: ExtractedPlatformItem[] = [];
  const ignored: IgnoredPlatformItem[] = [];

  for (let idx = 0; idx < serviceList.length; idx += 1) {
    const entry = serviceList[idx];
    const serviceName = typeof entry.serviceName === 'string' ? entry.serviceName.trim() : '';
    const serviceType = typeof entry.serviceType === 'string' ? entry.serviceType.toLowerCase() : '';
    const rawUrl = typeof entry.url === 'string' ? entry.url.trim() : '';
    const rank = typeof entry.rank === 'number' && Number.isFinite(entry.rank) ? entry.rank : idx + 1;

    if (!rawUrl) {
      if (serviceName) {
        ignored.push({serviceName, reason: 'Serviço listado sem URL de destino.'});
      }
      continue;
    }

    if (serviceType === 'prerelease' || serviceName.toLowerCase().includes('prerelease')) {
      ignored.push({
        serviceName: serviceName || 'Pré-save',
        reason: 'Link de pré-lançamento/pré-save não é um link final de streaming.',
      });
      continue;
    }

    const cleaned = cleanPlatformDestinationUrl(rawUrl);
    if (!cleaned) {
      ignored.push({serviceName: serviceName || rawUrl, reason: 'URL de destino inválida.'});
      continue;
    }

    const parsedUrl = new URL(cleaned);
    const nonDestReason = isNonDestinationUrl(parsedUrl);
    if (nonDestReason) {
      ignored.push({serviceName: serviceName || parsedUrl.hostname, reason: nonDestReason});
      continue;
    }

    const rule = matchPlatformRule(serviceName, parsedUrl);
    if (!rule) {
      ignored.push({
        serviceName: serviceName || parsedUrl.hostname,
        reason: 'Plataforma não reconhecida ou fora da lista suportada.',
      });
      continue;
    }

    items.push({
      platformSlug: rule.slug,
      platformName: rule.name,
      category: rule.category,
      sortOrder: rule.sortOrder,
      serviceName: serviceName || rule.name,
      externalUrl: cleaned,
      source: 'linkfire_tracking',
      rank,
    });
  }

  const title =
    typeof parsed.landingTitle === 'string' && parsed.landingTitle.trim()
      ? parsed.landingTitle.trim()
      : null;
  const distributorName =
    typeof parsed.organisationName === 'string' && parsed.organisationName.trim()
      ? parsed.organisationName.trim()
      : null;
  const upcs = Array.isArray(parsed.upcs)
    ? parsed.upcs.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];

  return {items, ignored, title, distributorName, upcs};
}

function collectUrlsFromJsonNode(node: unknown, depth: number, out: string[]): void {
  if (depth > 8 || out.length >= 200 || node === null || node === undefined) return;
  if (typeof node === 'string') {
    if (node.startsWith('http://') || node.startsWith('https://')) {
      out.push(node);
    }
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectUrlsFromJsonNode(item, depth + 1, out);
      if (out.length >= 200) break;
    }
    return;
  }
  if (typeof node === 'object') {
    for (const value of Object.values(node as Record<string, unknown>)) {
      collectUrlsFromJsonNode(value, depth + 1, out);
      if (out.length >= 200) break;
    }
  }
}

function parseJsonScriptByType(
  html: string,
  scriptRegex: RegExp,
  source: 'json_ld' | 'next_data'
): ExtractedPlatformItem[] {
  const urls: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const content = match[1]?.trim();
    if (!content) continue;
    try {
      const json = JSON.parse(content) as unknown;
      collectUrlsFromJsonNode(json, 0, urls);
    } catch {
      // Ignora script JSON malformado sem interromper a extração.
    }
  }

  const items: ExtractedPlatformItem[] = [];
  let rank = 1;
  for (const rawUrl of urls) {
    const cleaned = cleanPlatformDestinationUrl(rawUrl);
    if (!cleaned) continue;
    const parsedUrl = new URL(cleaned);
    if (isNonDestinationUrl(parsedUrl)) continue;
    const rule = matchPlatformRule(null, parsedUrl);
    if (!rule) continue;
    items.push({
      platformSlug: rule.slug,
      platformName: rule.name,
      category: rule.category,
      sortOrder: rule.sortOrder,
      serviceName: rule.name,
      externalUrl: cleaned,
      source,
      rank,
    });
    rank += 1;
  }
  return items;
}

function parseHtmlAnchors(html: string): ExtractedPlatformItem[] {
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  const hrefRegex = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
  const dataServiceRegex = /\bdata-(?:service|platform|media-service|music-service)(?:name)?\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  const items: ExtractedPlatformItem[] = [];
  let rank = 1;
  let match: RegExpExecArray | null;

  while ((match = anchorRegex.exec(html)) !== null) {
    const attrs = match[1] ?? '';
    const hrefMatch = hrefRegex.exec(attrs);
    const rawHref = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '') : '';
    if (!rawHref) continue;

    const cleaned = cleanPlatformDestinationUrl(rawHref);
    if (!cleaned) continue;
    const parsedUrl = new URL(cleaned);
    if (isNonDestinationUrl(parsedUrl)) continue;

    const serviceAttrMatch = dataServiceRegex.exec(attrs);
    const serviceHint = serviceAttrMatch ? (serviceAttrMatch[1] ?? serviceAttrMatch[2] ?? null) : null;
    const rule = matchPlatformRule(serviceHint, parsedUrl);
    if (!rule) continue;

    items.push({
      platformSlug: rule.slug,
      platformName: rule.name,
      category: rule.category,
      sortOrder: rule.sortOrder,
      serviceName: serviceHint ?? rule.name,
      externalUrl: cleaned,
      source: 'html_anchor',
      rank,
    });
    rank += 1;
  }

  return items;
}

function extractHtmlTitle(html: string): string | null {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!m) return null;
  const cleaned = decodeHtmlEntities(m[1].replace(/\s+/g, ' ').trim());
  return cleaned || null;
}

function detectJavaScriptOnlyShell(html: string): boolean {
  const hasSpaRoot =
    /<div[^>]+id\s*=\s*["'](?:root|app|__next|__nuxt)["'][^>]*>\s*<\/div>/i.test(html);
  const scriptCount = (html.match(/<script\b/gi) ?? []).length;
  const anchorCount = (html.match(/<a\b[^>]+href=/gi) ?? []).length;
  const textWithoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (hasSpaRoot && anchorCount === 0 && scriptCount >= 1) return true;
  if (scriptCount >= 2 && textWithoutScripts.length < 180 && anchorCount === 0) return true;
  return false;
}

function deduplicateExtractedPlatforms(items: ExtractedPlatformItem[]): ExtractedPlatformItem[] {
  const bySlug = new Map<string, ExtractedPlatformItem>();
  const amazonMusicUrls = new Set<string>();

  // Ordena por prioridade (rank crescente) e evita cadastrar Amazon Prime duplicado com a mesma URL do Amazon Music.
  const sorted = [...items].sort((a, b) => a.rank - b.rank);
  for (const item of sorted) {
    if (item.platformSlug === 'amazon-music') {
      amazonMusicUrls.add(item.externalUrl);
    }
  }

  for (const item of sorted) {
    if (item.platformSlug === 'amazon-prime' && amazonMusicUrls.has(item.externalUrl)) {
      continue;
    }
    if (!bySlug.has(item.platformSlug)) {
      bySlug.set(item.platformSlug, item);
    }
  }

  return [...bySlug.values()].sort((a, b) => a.rank - b.rank);
}

/**
 * Faz o parse estruturado do HTML do Smartlink (Linkfire/Somvibe, JSON-LD, __NEXT_DATA__ e âncoras <a>).
 */
export function parseSmartlinkHtml(
  html: string,
  meta: {sourceUrl: string; finalUrl: string; redirectCount: number}
): SmartlinkExtractionResult {
  const warnings: string[] = [];
  const ignored: IgnoredPlatformItem[] = [];

  const linkfire = parseLinkfireTrackingFromHtml(html);
  if (linkfire && linkfire.items.length > 0) {
    ignored.push(...linkfire.ignored);
    const platforms = deduplicateExtractedPlatforms(linkfire.items);
    if (linkfire.ignored.length > 0) {
      warnings.push(
        `${linkfire.ignored.length} item(ns) do Smartlink foram ignorados por não serem links finais de streaming (ex.: pré-save ou serviço não suportado).`
      );
    }
    return {
      sourceUrl: meta.sourceUrl,
      finalUrl: meta.finalUrl,
      redirectCount: meta.redirectCount,
      extractionMethod: 'linkfire_tracking',
      sourceTitle: linkfire.title ?? extractHtmlTitle(html),
      distributorName: linkfire.distributorName,
      detectedUpcs: linkfire.upcs,
      requiresJavaScript: false,
      warnings,
      ignored,
      platforms,
    };
  }

  if (linkfire?.ignored.length) {
    ignored.push(...linkfire.ignored);
  }

  const jsonLdItems = parseJsonScriptByType(
    html,
    /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    'json_ld'
  );
  if (jsonLdItems.length > 0) {
    return {
      sourceUrl: meta.sourceUrl,
      finalUrl: meta.finalUrl,
      redirectCount: meta.redirectCount,
      extractionMethod: 'json_ld',
      sourceTitle: linkfire?.title ?? extractHtmlTitle(html),
      distributorName: linkfire?.distributorName ?? null,
      detectedUpcs: linkfire?.upcs ?? [],
      requiresJavaScript: false,
      warnings,
      ignored,
      platforms: deduplicateExtractedPlatforms(jsonLdItems),
    };
  }

  const nextDataItems = parseJsonScriptByType(
    html,
    /<script[^>]+id\s*=\s*["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/gi,
    'next_data'
  );
  if (nextDataItems.length > 0) {
    return {
      sourceUrl: meta.sourceUrl,
      finalUrl: meta.finalUrl,
      redirectCount: meta.redirectCount,
      extractionMethod: 'next_data',
      sourceTitle: linkfire?.title ?? extractHtmlTitle(html),
      distributorName: linkfire?.distributorName ?? null,
      detectedUpcs: linkfire?.upcs ?? [],
      requiresJavaScript: false,
      warnings,
      ignored,
      platforms: deduplicateExtractedPlatforms(nextDataItems),
    };
  }

  const anchorItems = parseHtmlAnchors(html);
  if (anchorItems.length > 0) {
    return {
      sourceUrl: meta.sourceUrl,
      finalUrl: meta.finalUrl,
      redirectCount: meta.redirectCount,
      extractionMethod: 'html_anchor',
      sourceTitle: linkfire?.title ?? extractHtmlTitle(html),
      distributorName: linkfire?.distributorName ?? null,
      detectedUpcs: linkfire?.upcs ?? [],
      requiresJavaScript: false,
      warnings,
      ignored,
      platforms: deduplicateExtractedPlatforms(anchorItems),
    };
  }

  const requiresJavaScript = detectJavaScriptOnlyShell(html);
  if (requiresJavaScript) {
    warnings.push(
      'Esta página parece carregar os links dinamicamente via JavaScript no navegador. Sem navegador headless ou API do agregador, os destinos não estão disponíveis no HTML inicial.'
    );
  } else {
    warnings.push(
      'Nenhum link de plataforma reconhecido foi encontrado no HTML inicial deste Smartlink.'
    );
  }

  return {
    sourceUrl: meta.sourceUrl,
    finalUrl: meta.finalUrl,
    redirectCount: meta.redirectCount,
    extractionMethod: 'none',
    sourceTitle: linkfire?.title ?? extractHtmlTitle(html),
    distributorName: linkfire?.distributorName ?? null,
    detectedUpcs: linkfire?.upcs ?? [],
    requiresJavaScript,
    warnings,
    ignored,
    platforms: [],
  };
}

export async function extractSmartlinkPlatforms(
  rawUrl: string,
  options: SmartlinkFetcherOptions = {}
): Promise<SmartlinkExtractionResult> {
  const fetched = await fetchSmartlinkHtmlSafely(rawUrl, options);
  return parseSmartlinkHtml(fetched.html, {
    sourceUrl: rawUrl.trim(),
    finalUrl: fetched.finalUrl,
    redirectCount: fetched.redirectCount,
  });
}

export function findPlatformRuleBySlugOrName(slug: string, name: string): PlatformRule | null {
  const normSlug = slug.trim().toLowerCase();
  const normName = normalizeToken(name);
  return (
    SUPPORTED_PLATFORM_RULES.find(
      (r) =>
        r.slug === normSlug ||
        normalizeToken(r.name) === normName ||
        r.serviceAliases.some((a) => normalizeToken(a) === normName)
    ) ?? null
  );
}
