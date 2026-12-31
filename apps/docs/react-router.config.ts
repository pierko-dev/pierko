import { glob, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

import type { Config } from '@react-router/dev/config';
import { createGetUrl, getSlugs } from 'fumadocs-core/source';

import { DOCS_ROUTE } from './app/consts';

const getUrl = createGetUrl(DOCS_ROUTE);

export default {
  ssr: false,
  async prerender({ getStaticPaths }) {
    const paths = getStaticPaths();

    for await (const entry of glob('**/*.{md,mdx}', { cwd: 'content/docs' })) {
      paths.push(getUrl(getSlugs(entry)));
    }

    paths.push('/404');

    return paths;
  },
  async buildEnd({ reactRouterConfig }) {
    const clientDir = join(reactRouterConfig.buildDirectory, 'client');
    await rename(join(clientDir, '404', 'index.html'), join(clientDir, '404.html'));
    await rm(join(clientDir, '404'), { recursive: true, force: true });
    await rm(join(clientDir, '404.data'), { force: true });
  },
} satisfies Config;
