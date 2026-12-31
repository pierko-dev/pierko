import styled from '@emotion/styled';
import { useFumadocsLoader } from 'fumadocs-core/source/client';
import type { CompiledMDXProperties } from 'fumadocs-mdx';
import { createClientLoader } from 'fumadocs-mdx/runtime/browser';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { DocsBody, DocsDescription, DocsPage, DocsTitle, PageFooter } from 'fumadocs-ui/layouts/docs/page';

import { APP_NAME } from '../consts';
import { baseLayoutProps } from '../layout-props';
import { source } from '../source';
import { useMDXComponents } from '../use-mdx-components';

import type { Route } from './+types/docs';

type DocsFrontmatter = {
  title: string;
  description?: string;
};

const docsGlob = import.meta.glob<CompiledMDXProperties<DocsFrontmatter>>('../../content/docs/**/*.{md,mdx}', {
  base: '../../content/docs',
});

const StyledDocsPage = styled(DocsPage)`
  max-width: 1300px;
`;

const StyledDocsTitle = styled(DocsTitle)`
  font-size: 2.5rem;
  line-height: 1.15;
  letter-spacing: -0.02em;
  font-weight: 700;
  color: var(--color-fd-primary);
`;

const StyledPageFooter = styled(PageFooter)`
  margin-top: 5rem;
`;

const docsClientLoader = createClientLoader(docsGlob, {
  id: 'docs',
  component({ default: Body, frontmatter: { description, title }, toc }) {
    return (
      <StyledDocsPage toc={toc} slots={{ footer: StyledPageFooter }}>
        <title>{`${title} | ${APP_NAME}`}</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={`${title} | ${APP_NAME}`} />
        {description ? <meta property="og:description" content={description} /> : null}
        <StyledDocsTitle>{title}</StyledDocsTitle>
        <DocsDescription>{description}</DocsDescription>
        <DocsBody>
          <Body components={useMDXComponents()} />
        </DocsBody>
      </StyledDocsPage>
    );
  },
});

export async function loader({ params }: Route.LoaderArgs) {
  const slugs = params['*'].split('/').filter((segment) => segment.length > 0);
  const page = source.getPage(slugs);

  if (!page) {
    throw new Response('Not found', { status: 404 });
  }

  const { path } = page;

  await docsClientLoader.preload(path);

  return { pageTree: await source.serializePageTree(source.getPageTree()), path };
}

export async function clientLoader({ serverLoader }: Route.ClientLoaderArgs) {
  const data = await serverLoader();

  await docsClientLoader.preload(data.path);

  return data;
}

clientLoader.hydrate = true as const;

export default function Page({ loaderData }: Route.ComponentProps) {
  const { pageTree, path } = useFumadocsLoader(loaderData);

  return (
    <DocsLayout {...baseLayoutProps()} tree={pageTree}>
      {docsClientLoader.useContent(path)}
    </DocsLayout>
  );
}
