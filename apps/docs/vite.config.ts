import { reactRouter } from '@react-router/dev/vite';
import { remarkMdxFiles } from 'fumadocs-core/mdx-plugins';
import { fumadocsMdx } from 'fumadocs-mdx/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    fumadocsMdx({
      updateViteConfig: false,
      globalOptions: { mdxOptions: { remarkPlugins: [remarkMdxFiles] } },
    }),
    reactRouter(),
  ],
  optimizeDeps: {
    exclude: ['fumadocs-mdx'],
  },
  ssr: {
    noExternal: ['fumadocs-core', 'fumadocs-ui', '@fumadocs/base-ui'],
  },
});
