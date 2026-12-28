import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { importFolder, resolveDefaultDir, withCallerDirs } from './import-folder.ts';

describe('importFolder', () => {
  const tempDirs: Array<string> = [];

  const createTempDir = async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pierko-import-folder-'));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('dynamically imports all .js and .ts modules recursively and ignores non-code, declaration, and test files', async () => {
    const dir = await createTempDir();
    await mkdir(join(dir, 'nested'), { recursive: true });

    await writeFile(join(dir, 'first.js'), 'export const value = "first";\n');
    await writeFile(join(dir, 'nested', 'second.mjs'), 'export const value = "second";\n');
    await writeFile(join(dir, 'first.d.ts'), 'export declare const value: string;\n');
    await writeFile(join(dir, 'first.spec.js'), 'throw new Error("spec files should not be imported");\n');
    await writeFile(join(dir, 'nested', 'second.test.js'), 'throw new Error("test files should not be imported");\n');
    await writeFile(join(dir, 'readme.txt'), 'not a module\n');

    const modules = await importFolder(dir);
    const values = modules.map((mod) => (mod as { value: string }).value).sort();

    expect(values).toEqual(['first', 'second']);
  });

  it('respects ignore glob patterns', async () => {
    const dir = await createTempDir();
    await mkdir(join(dir, 'ignored'), { recursive: true });

    await writeFile(join(dir, 'keep.js'), 'export const label = "keep";\n');
    await writeFile(join(dir, 'ignored', 'skip.js'), 'export const label = "skip";\n');

    const modules = await importFolder(dir, ['ignored/**']);

    expect(modules).toHaveLength(1);
    expect((modules[0] as { label: string }).label).toBe('keep');
  });

  it('returns an empty array for an empty directory', async () => {
    const dir = await createTempDir();
    expect(await importFolder(dir)).toEqual([]);
  });

  it('throws when the provided directory does not exist or is a file', async () => {
    const dir = await createTempDir();
    const missing = join(dir, 'missing');
    const file = join(dir, 'not-a-dir.js');
    await writeFile(file, 'export {};\n');

    await expect(importFolder(missing)).rejects.toThrow(`Directory "${missing}" does not exist or is not a directory.`);
    await expect(importFolder(file)).rejects.toThrow(`Directory "${file}" does not exist or is not a directory.`);
  });
});

describe('resolveDefaultDir', () => {
  const tempDirs: Array<string> = [];
  const originalArgv1 = process.argv[1];
  const originalCwd = process.cwd();

  const createTempDir = async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pierko-default-dir-'));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    process.argv[1] = originalArgv1;
    process.chdir(originalCwd);
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('resolves the folder next to the running entry script when it exists', async () => {
    const dir = await createTempDir();
    const resolversDir = join(dir, 'resolvers');
    await mkdir(resolversDir, { recursive: true });

    process.argv[1] = join(dir, 'main.js');

    expect(resolveDefaultDir('resolvers')).toBe(resolversDir);
  });

  it('falls back to process.cwd() when the folder exists there instead of next to the entry script', async () => {
    const entryRoot = await createTempDir();
    const cwdRoot = await createTempDir();
    const cwdResolvers = join(cwdRoot, 'resolvers');
    await mkdir(cwdResolvers, { recursive: true });

    process.argv[1] = join(entryRoot, 'main.js');
    process.chdir(cwdRoot);

    expect(resolveDefaultDir('resolvers')).toBe(join(process.cwd(), 'resolvers'));
  });

  it('resolves the folder next to the calling module even when process.argv[1] is a runner inside node_modules and across async boundaries', async () => {
    const appDir = await createTempDir();
    const cwdRoot = await createTempDir();
    const resolversDir = join(appDir, 'resolvers');
    await mkdir(resolversDir, { recursive: true });

    const callerFile = join(appDir, 'main.mjs');
    await writeFile(
      callerFile,
      `export const invoke = (run) => run(async () => {
        await Promise.resolve();
        return true;
      });\n`,
    );

    process.argv[1] = join(cwdRoot, 'node_modules', '@nx', 'js', 'runner.js');
    process.chdir(cwdRoot);

    const { invoke } = (await import(pathToFileURL(callerFile).href)) as {
      invoke: (run: (fn: () => Promise<boolean>) => Promise<string>) => Promise<string>;
    };

    const resolved = await invoke((asyncWork) =>
      withCallerDirs(async () => {
        await asyncWork();
        return resolveDefaultDir('resolvers');
      }),
    );

    expect(resolved).toBe(resolversDir);
  });

  it('throws when neither the entry-relative nor cwd fallback directory exists', async () => {
    const entryRoot = await createTempDir();
    const cwdRoot = await createTempDir();

    process.argv[1] = join(entryRoot, 'main.js');
    process.chdir(cwdRoot);

    expect(() => resolveDefaultDir('resolvers')).toThrow('Could not find default "resolvers" directory');
  });
});
