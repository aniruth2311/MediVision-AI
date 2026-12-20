import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const PROTECTED_TOP_LEVEL_PREFIXES = ['/data', '/server', '/ml', '/.git'] as const;

function stripQueryAndHash(raw: string): string {
  return raw.split('?')[0]?.split('#')[0] ?? '';
}

function safeDecode(input: string): string {
  let current = input;
  for (let i = 0; i < 2; i += 1) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) break;
      current = next;
    } catch {
      const partial = current.replace(/%([0-9a-fA-F]{2})/g, (match, hex: string) => {
        const code = Number.parseInt(hex, 16);
        return code < 0x80 ? String.fromCharCode(code) : match;
      });
      if (partial === current) break;
      current = partial;
    }
  }
  return current;
}

function toForwardSlashesCollapsed(input: string): string {
  return input.replace(/\\/g, '/').replace(/\/+/g, '/');
}

function normalizeCandidate(raw: string): string {
  const withoutQuery = stripQueryAndHash(raw);
  const decoded = toForwardSlashesCollapsed(safeDecode(withoutQuery));
  const prefixed = decoded.startsWith('/') ? decoded : `/${decoded}`;
  const normalized = path.posix.normalize(prefixed);
  return normalized.toLowerCase();
}

function normalizeFilesystemPath(rawFsPath: string): string {
  const slashPath = toForwardSlashesCollapsed(rawFsPath);
  const winDriveMatch = /^\/?([a-zA-Z]:)(.*)$/.exec(slashPath);
  if (winDriveMatch) {
    const drive = winDriveMatch[1].toLowerCase();
    const rest = winDriveMatch[2] || '/';
    const normalized = path.win32.normalize(`${drive}${rest}`).replace(/\\/g, '/').toLowerCase();
    if (/^[a-z]:\/$/.test(normalized)) {
      return normalized;
    }
    return normalized.replace(/\/+$/, '');
  }

  const posixInput = slashPath.startsWith('/') ? slashPath : `/${slashPath}`;
  const normalized = path.posix.normalize(posixInput).toLowerCase();
  if (normalized === '/') {
    return '/';
  }
  return normalized.replace(/\/+$/, '');
}

function normalizeProjectRoot(projectRoot: string): string {
  const trimmed = projectRoot.trim();
  if (/^[a-zA-Z]:/.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('\\')) {
    return normalizeFilesystemPath(trimmed);
  }
  return normalizeFilesystemPath(path.resolve(trimmed));
}

function extractViteFsPath(raw: string): string | null {
  const withoutQuery = stripQueryAndHash(raw);
  const decoded = toForwardSlashesCollapsed(safeDecode(withoutQuery));
  const prefixed = decoded.startsWith('/') ? decoded : `/${decoded}`;
  const parts = prefixed.split('/').filter(Boolean);

  const stack: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const seg = parts[i];
    if (seg === '.') continue;
    if (seg === '..') {
      stack.pop();
      continue;
    }

    if (stack.length === 0) {
      if (seg.toLowerCase() === '@fs') {
        const rest = parts.slice(i + 1).join('/');
        return rest ? `/${rest}` : '/';
      }
      const winDriveMatch = /^@fs([a-zA-Z]:.*)$/i.exec(seg);
      if (winDriveMatch) {
        const rest = parts.slice(i + 1).join('/');
        return rest ? `${winDriveMatch[1]}/${rest}` : `${winDriveMatch[1]}/`;
      }
    }

    stack.push(seg);
  }

  return null;
}

function hasSensitiveSegment(normalizedPath: string): boolean {
  const segments = normalizedPath.split('/').filter(Boolean);
  for (const seg of segments) {
    const beforeNull = seg.split('\0')[0] ?? '';
    const cleaned = beforeNull.replace(/[\s.]+$/, '');
    if (cleaned === '.env' || cleaned.startsWith('.env.') || cleaned === '.git') {
      return true;
    }
  }
  return false;
}

function matchesProtectedRootPrefix(fsPath: string, normalizedRoot: string): boolean {
  const rootBase = normalizedRoot === '/' ? '' : normalizedRoot.replace(/\/+$/, '');
  for (const prefix of PROTECTED_TOP_LEVEL_PREFIXES) {
    const rootTarget = `${rootBase}${prefix}`;
    if (fsPath === rootTarget || fsPath.startsWith(`${rootTarget}/`)) {
      return true;
    }
  }
  return false;
}

/**
 * Determines whether a request URL/path targets a protected environment file
 * (`/.env`, `/.env.*`, case variations, URL-encoded variants) or protected
 * backend/storage/ML directories (`/data`, `/server`, `/ml`, `/.git`).
 *
 * Explicitly preserves legitimate frontend assets such as `/src/data/platformData.ts`.
 */
export function isProtectedSensitivePath(rawUrlOrPath: string, projectRoot?: string): boolean {
  if (!rawUrlOrPath || typeof rawUrlOrPath !== 'string') return false;

  const lower = normalizeCandidate(rawUrlOrPath);
  const rawLower = stripQueryAndHash(rawUrlOrPath).toLowerCase();

  // Block exact or trailing-slash top-level sensitive directories (/data, /server, /ml, /.git)
  for (const prefix of PROTECTED_TOP_LEVEL_PREFIXES) {
    if (lower === prefix || lower.startsWith(`${prefix}/`)) {
      return true;
    }
    if (rawLower === prefix || rawLower.startsWith(`${prefix}/`)) {
      return true;
    }
  }

  // Block `.env` and `.env.*` in any path segment (including `/.env`, `/.ENV`, `/%2eenv`, `/.env.example`)
  if (hasSensitiveSegment(lower)) {
    return true;
  }

  const normalizedRoot = projectRoot ? normalizeProjectRoot(projectRoot) : null;

  // Guard Vite `/@fs/<projectRoot>/(data|server|ml|.git)` and `/@fsC:\<projectRoot>\...` bypass attempts
  // while preserving `/src/data/...`
  const viteFsPath = extractViteFsPath(rawUrlOrPath);
  if (viteFsPath !== null) {
    const normalizedFsPath = normalizeFilesystemPath(viteFsPath);
    if (hasSensitiveSegment(normalizedFsPath)) {
      return true;
    }
    if (normalizedRoot && matchesProtectedRootPrefix(normalizedFsPath, normalizedRoot)) {
      return true;
    }
  }

  // Also check direct Windows drive paths (e.g. `C:\medivision-ai\data\...`) against projectRoot
  const decodedDirect = toForwardSlashesCollapsed(safeDecode(stripQueryAndHash(rawUrlOrPath)));
  if (/^\/?[a-zA-Z]:/.test(decodedDirect)) {
    const normalizedDirect = normalizeFilesystemPath(decodedDirect);
    if (hasSensitiveSegment(normalizedDirect)) {
      return true;
    }
    if (normalizedRoot && matchesProtectedRootPrefix(normalizedDirect, normalizedRoot)) {
      return true;
    }
  }

  return false;
}

export function createSensitivePathGuard(projectRoot?: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const candidate = req.originalUrl || req.url || req.path || '';
    if (isProtectedSensitivePath(candidate, projectRoot) || isProtectedSensitivePath(req.path || '', projectRoot)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    next();
  };
}
