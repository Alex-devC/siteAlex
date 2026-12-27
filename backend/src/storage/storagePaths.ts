import fsp from 'node:fs/promises';
import path from 'node:path';

export type StorageCategory =
  | 'imagens'
  | 'fotos'
  | 'musicas'
  | 'previews'
  | 'dj-network'
  | 'documentos'
  | 'outros';

export type ImageScope = 'coletivo' | 'projetos' | 'geral';

export type DjStorageSubcategory =
  | 'stems'
  | 'instrumentais'
  | 'vocais'
  | 'remixes'
  | 'promocionais';

export type MediaVisibility = 'PUBLIC' | 'PRIVATE_DJ' | 'ADMIN_ONLY';

export interface StorageDestination {
  category: StorageCategory;
  projectSlug?: string;
  imageScope?: ImageScope;
  djSubcategory?: DjStorageSubcategory;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const PUBLIC_STORAGE_PREFIXES = ['imagens/', 'fotos/', 'previews/', 'musicas/'] as const;
export const PRIVATE_DJ_STORAGE_PREFIXES = ['dj-network/'] as const;
export const ADMIN_ONLY_STORAGE_PREFIXES = ['documentos/', 'outros/', 'temp/'] as const;

export const ALLOWED_EXTENSIONS_BY_CATEGORY: Record<StorageCategory, readonly string[]> = {
  imagens: ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.avif'],
  fotos: ['.jpg', '.jpeg', '.png', '.webp', '.avif'],
  musicas: ['.mp3', '.wav', '.flac', '.m4a', '.ogg'],
  previews: ['.mp3', '.m4a', '.ogg', '.wav'],
  'dj-network': ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.zip', '.rar', '.7z', '.pdf', '.png', '.jpg'],
  documentos: ['.pdf', '.txt', '.md', '.doc', '.docx', '.csv'],
  outros: ['.zip', '.pdf', '.jpg', '.jpeg', '.png', '.webp', '.mp3', '.wav', '.flac', '.m4a', '.ogg'],
};

const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
};

export function detectMimeTypeFromExtension(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return MIME_BY_EXTENSION[ext] ?? 'application/octet-stream';
}

/**
 * Sanitiza apenas segmentos de diretório (categoria/slug), impedindo path traversal.
 */
export function assertSafeSlug(value: string, label: string): string {
  const normalized = value.trim().toLowerCase();
  if (!SLUG_REGEX.test(normalized)) {
    throw new Error(`${label} inválido: "${value}".`);
  }
  return normalized;
}

/**
 * Valida e sanitiza o nome físico mantendo legibilidade e o nome original preservado.
 * Rejeita separadores de diretório, caracteres de controle, dotfiles e sequências de traversal.
 */
export function sanitizeStorageFileName(rawOriginalName: string): string {
  if (rawOriginalName.includes('\0')) {
    throw new Error('Nome de arquivo inválido (byte nulo detectado).');
  }

  const baseName = path.basename(rawOriginalName.replaceAll('\\', '/')).trim();

  if (!baseName || baseName === '.' || baseName === '..' || baseName.startsWith('.')) {
    throw new Error('Nome de arquivo inválido.');
  }

  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim();

  if (
    !cleaned ||
    cleaned === '.' ||
    cleaned === '..' ||
    cleaned.startsWith('.') ||
    cleaned.includes('..')
  ) {
    throw new Error('Nome de arquivo contém caracteres não permitidos.');
  }

  return cleaned;
}

/**
 * Normaliza e valida um caminho relativo usando apenas `/` e sem traversal ou dotfiles.
 */
export function normalizeRelativeStoragePath(rawRelativePath: string): string {
  if (!rawRelativePath || rawRelativePath.includes('\0')) {
    throw new Error('Caminho relativo de armazenamento inválido.');
  }

  const unified = rawRelativePath.replaceAll('\\', '/').trim();
  if (!unified || unified.startsWith('/') || /^[a-zA-Z]:/.test(unified)) {
    throw new Error('Acesso bloqueado: caminho absoluto não permitido.');
  }

  const segments = unified.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    throw new Error('Acesso bloqueado: segmento inválido ou tentativa de path traversal.');
  }

  return segments.join('/');
}

/**
 * Resolve o diretório relativo dentro de storage/ seguindo rigorosamente a hierarquia aprovada:
 * - sem subpastas automáticas por ano/mês/data.
 */
export function resolveRelativeDirectory(destination: StorageDestination): string {
  switch (destination.category) {
    case 'imagens': {
      const scope = destination.imageScope ?? (destination.projectSlug ? 'projetos' : 'geral');
      if (scope === 'coletivo') return 'imagens/coletivo';
      if (scope === 'geral') return 'imagens/geral';
      if (!destination.projectSlug) {
        throw new Error('projectSlug é obrigatório para imagens na pasta projetos.');
      }
      return `imagens/projetos/${assertSafeSlug(destination.projectSlug, 'projectSlug')}`;
    }
    case 'fotos': {
      if (!destination.projectSlug) {
        throw new Error('projectSlug é obrigatório para a categoria fotos.');
      }
      return `fotos/${assertSafeSlug(destination.projectSlug, 'projectSlug')}`;
    }
    case 'musicas': {
      if (!destination.projectSlug) {
        throw new Error('projectSlug é obrigatório para a categoria musicas.');
      }
      return `musicas/${assertSafeSlug(destination.projectSlug, 'projectSlug')}`;
    }
    case 'previews': {
      if (!destination.projectSlug) {
        throw new Error('projectSlug é obrigatório para a categoria previews.');
      }
      return `previews/${assertSafeSlug(destination.projectSlug, 'projectSlug')}`;
    }
    case 'dj-network': {
      if (!destination.djSubcategory) {
        throw new Error('djSubcategory é obrigatória para a categoria dj-network.');
      }
      return `dj-network/${assertSafeSlug(destination.djSubcategory, 'djSubcategory')}`;
    }
    case 'documentos':
      return 'documentos';
    case 'outros':
      return 'outros';
  }
}

/**
 * Separação efetiva entre diretórios públicos, privados da DJ Network e administrativos.
 */
export function assertVisibilityAllowedForDestination(
  destination: StorageDestination,
  visibility: MediaVisibility
): void {
  if (destination.category === 'dj-network' && visibility === 'PUBLIC') {
    throw new Error(
      'Violação de visibilidade: arquivos em dj-network/ nunca podem ter visibilidade PUBLIC.'
    );
  }
  if (destination.category === 'documentos' && visibility !== 'ADMIN_ONLY') {
    throw new Error(
      'Violação de visibilidade: arquivos em documentos/ devem ter visibilidade ADMIN_ONLY.'
    );
  }
  if (destination.category === 'outros' && visibility === 'PUBLIC') {
    throw new Error(
      'Violação de visibilidade: arquivos em outros/ não são expostos automaticamente como PUBLIC.'
    );
  }
}

export function isPublicRelativePath(rawRelativePath: string): boolean {
  try {
    const normalized = normalizeRelativeStoragePath(rawRelativePath);
    return PUBLIC_STORAGE_PREFIXES.some((prefix) => normalized.startsWith(prefix));
  } catch {
    return false;
  }
}

export function getRequiredVisibilityZone(
  rawRelativePath: string
): MediaVisibility {
  const normalized = normalizeRelativeStoragePath(rawRelativePath);
  if (PRIVATE_DJ_STORAGE_PREFIXES.some((p) => normalized.startsWith(p))) {
    return 'PRIVATE_DJ';
  }
  if (ADMIN_ONLY_STORAGE_PREFIXES.some((p) => normalized.startsWith(p))) {
    return 'ADMIN_ONLY';
  }
  if (PUBLIC_STORAGE_PREFIXES.some((p) => normalized.startsWith(p))) {
    return 'PUBLIC';
  }
  return 'ADMIN_ONLY';
}

/**
 * Resolve um caminho relativo dentro de storageRoot com proteção estrita contra path traversal.
 */
export function resolveSafeStoragePath(storageRootAbsolute: string, relativePath: string): string {
  if (relativePath.includes('\0')) {
    throw new Error('Acesso bloqueado: byte nulo detectado.');
  }

  const normalizedRoot = path.resolve(storageRootAbsolute);
  const candidate = path.resolve(normalizedRoot, relativePath.replaceAll('\\', '/'));

  if (candidate !== normalizedRoot && !candidate.startsWith(`${normalizedRoot}${path.sep}`)) {
    throw new Error('Acesso bloqueado: tentativa de path traversal detectada.');
  }

  return candidate;
}

/**
 * Verifica contenção real no sistema de arquivos (impede fuga via symlink).
 */
export async function assertContainedRealPath(
  storageRootAbsolute: string,
  candidateAbsolute: string
): Promise<string> {
  const [realRoot, realCandidate] = await Promise.all([
    fsp.realpath(storageRootAbsolute),
    fsp.realpath(candidateAbsolute),
  ]);

  if (realCandidate !== realRoot && !realCandidate.startsWith(`${realRoot}${path.sep}`)) {
    throw new Error('Acesso bloqueado: link simbólico fora da raiz do armazenamento.');
  }

  return realCandidate;
}

/**
 * Gera cabeçalho HTTP Content-Disposition preservando exatamente o nome original
 * no download (suporte ASCII fallback + UTF-8 conforme RFC 5987).
 */
export function buildContentDisposition(
  originalName: string,
  disposition: 'attachment' | 'inline' = 'attachment'
): string {
  const safeDisplay = path
    .basename(originalName.replaceAll('\\', '/'))
    .replace(/[\r\n"]/g, '')
    .trim();

  const asciiFallback =
    safeDisplay
      .normalize('NFKD')
      .replace(/[^\x20-\x7e]/g, '')
      .replace(/["\\;]/g, '_') || 'download';

  const encodedUtf8 = encodeURIComponent(safeDisplay).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );

  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
}

export function isExtensionAllowed(category: StorageCategory, fileName: string): boolean {
  const ext = path.extname(fileName).toLowerCase();
  const allowed = ALLOWED_EXTENSIONS_BY_CATEGORY[category];
  return allowed.includes(ext);
}
