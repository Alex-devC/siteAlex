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

export const ALLOWED_EXTENSIONS_BY_CATEGORY: Record<StorageCategory, readonly string[]> = {
  imagens: ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.avif'],
  fotos: ['.jpg', '.jpeg', '.png', '.webp', '.avif'],
  musicas: ['.mp3', '.wav', '.flac', '.m4a', '.ogg'],
  previews: ['.mp3', '.m4a', '.ogg', '.wav'],
  'dj-network': ['.mp3', '.wav', '.flac', '.zip', '.rar', '.7z', '.pdf', '.png', '.jpg'],
  documentos: ['.pdf', '.txt', '.md', '.doc', '.docx', '.csv'],
  outros: ['.zip', '.pdf', '.jpg', '.jpeg', '.png', '.webp', '.mp3', '.wav'],
};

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
 * Rejeita separadores de diretório, caracteres de controle e sequências de traversal.
 */
export function sanitizeStorageFileName(rawOriginalName: string): string {
  // Remove qualquer componente de caminho eventualmente enviado pelo navegador
  const baseName = path.basename(rawOriginalName.replaceAll('\\', '/')).trim();

  if (!baseName || baseName === '.' || baseName === '..') {
    throw new Error('Nome de arquivo inválido.');
  }

  // Remove apenas caracteres proibidos em sistemas de arquivos e caracteres de controle
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..' || cleaned.includes('..')) {
    throw new Error('Nome de arquivo contém caracteres não permitidos.');
  }

  return cleaned;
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
 * Resolve um caminho relativo dentro de storageRoot com proteção estrita contra path traversal.
 */
export function resolveSafeStoragePath(storageRootAbsolute: string, relativePath: string): string {
  const normalizedRoot = path.resolve(storageRootAbsolute);
  const candidate = path.resolve(normalizedRoot, relativePath);

  if (candidate !== normalizedRoot && !candidate.startsWith(`${normalizedRoot}${path.sep}`)) {
    throw new Error('Acesso bloqueado: tentativa de path traversal detectada.');
  }

  return candidate;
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

  const asciiFallback = safeDisplay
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
