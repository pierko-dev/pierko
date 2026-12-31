import { glob } from 'node:fs/promises';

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

    return paths;
  },
} satisfies Config;
