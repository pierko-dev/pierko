import { File, Files, Folder } from 'fumadocs-ui/components/files';
import { Step, Steps } from 'fumadocs-ui/components/steps';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';

export const useMDXComponents = (components?: MDXComponents) =>
  ({ ...defaultMdxComponents, File, Files, Folder, Step, Steps, ...components }) satisfies MDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof useMDXComponents>;
}
