import { AsyncLocalStorage } from 'node:async_hooks';
import { statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import fg from 'fast-glob';

const DEFAULT_IGNORES = ['**/*.d.{ts,mts,cts}', '**/*.{spec,test}.{ts,mts,cts,js,mjs,cjs}'] as const;
const PIERKO_ROOT_DIR = resolve(import.meta.dirname, '..', '..');
const NODE_MODULES_SEGMENT = `${sep}node_modules${sep}`;
const callerDirsStorage = new AsyncLocalStorage<ReadonlyArray<string>>();

const isExistingDirectory = (dir: string) => {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
};

const isInternalPath = (filePath: string) => {
  if (filePath.includes(NODE_MODULES_SEGMENT)) {
    return true;
  }

  const rel = relative(PIERKO_ROOT_DIR, filePath);

  return !rel.startsWith('..') && !isAbsolute(rel);
};

const getCallerDirs = () => {
  const originalPrepare = Error.prepareStackTrace;

  try {
    Error.prepareStackTrace = (_, stack) => stack;
    const holder: { stack?: Array<NodeJS.CallSite> } = {};
    Error.captureStackTrace(holder, getCallerDirs);

    const dirs = (holder.stack ?? []).flatMap((frame) => {
      const fileName = frame.getFileName();

      if (!fileName || fileName.startsWith('node:')) {
        return [];
      }

      const filePath = fileName.startsWith('file://') ? fileURLToPath(fileName) : resolve(fileName);
      return isInternalPath(filePath) ? [] : [dirname(filePath)];
    });

    return [...new Set(dirs)];
  } finally {
    Error.prepareStackTrace = originalPrepare;
  }
};

/**
 * Captures the synchronous caller's directory stack once and preserves it across async hops
 * (e.g. from `pierko()` through `await initializeDatabase()` into `initializeRouter()`).
 */
export const withCallerDirs = <T>(fn: () => T) =>
  callerDirsStorage.getStore() ? fn() : callerDirsStorage.run(getCallerDirs(), fn);

/**
 * Resolves a conventional app subdirectory (e.g. `'resolvers'` or `'entities'`),
 * checking in order:
 * 1. Directories of user call-site files on the stack (handles wrappers like `@nx/js:node`, `tsx`, etc.)
 * 2. The directory of the running entry script (`process.argv[1]`, when outside `node_modules`)
 * 3. `process.cwd()`
 *
 * Throws if none of the candidate directories exist.
 */
export const resolveDefaultDir = (folder: string) => {
  const callerDirs = callerDirsStorage.getStore() ?? getCallerDirs();
  const entryScript = process.argv[1] ? resolve(process.argv[1]) : undefined;
  const entryDir = entryScript && !entryScript.includes(NODE_MODULES_SEGMENT) ? dirname(entryScript) : undefined;

  const baseDirs = [...new Set([...callerDirs, ...(entryDir ? [entryDir] : []), process.cwd()])];
  const candidates = baseDirs.map((baseDir) => join(baseDir, folder));
  const existing = candidates.find(isExistingDirectory);

  if (!existing) {
    throw new Error(
      `Could not find default "${folder}" directory (checked ${candidates.map((dir) => `"${dir}"`).join(', ')}). Create it or configure an explicit path or array.`,
    );
  }

  return existing;
};

export const importFolder = async (dir: string, ignore: Array<string> = []) => {
  const resolvedDir = resolve(dir);

  if (!isExistingDirectory(resolvedDir)) {
    throw new Error(`Directory "${resolvedDir}" does not exist or is not a directory.`);
  }

  const files = await fg('**/*.{ts,mts,cts,js,mjs,cjs}', {
    cwd: resolvedDir,
    absolute: true,
    ignore: [...DEFAULT_IGNORES, ...ignore],
  });

  return Promise.all(files.map((file) => import(pathToFileURL(file).href)));
};
