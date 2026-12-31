import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

import { DOCS_ROUTE } from './consts';

const docs = defineDocs({ dir: 'content/docs', docs: { async: true } });
export const source = loader({ baseUrl: DOCS_ROUTE, source: docs.toFumadocsSource() });
