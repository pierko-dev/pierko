import styled from '@emotion/styled';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';

import { APP_NAME, DOCS_ROUTE } from './consts';

const NavLogo = styled.img`
  width: 1.5rem;
  height: 1.5rem;
`;

export function baseLayoutProps(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          <NavLogo src="/favicon.svg" alt="" width={24} height={24} />
          {APP_NAME}
        </>
      ),
    },
    links: [{ text: 'Documentation', url: DOCS_ROUTE, on: 'nav', active: 'nested-url' }],
  };
}
