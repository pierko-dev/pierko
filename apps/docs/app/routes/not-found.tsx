import { Link } from 'react-router';

import styled from '@emotion/styled';
import { HomeLayout } from 'fumadocs-ui/layouts/home';

import { APP_NAME, DOCS_ROUTE } from '../consts';
import { baseLayoutProps } from '../layout-props';

const Container = styled.div`
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  flex: 1;
`;

const StatusCode = styled.p`
  font-size: 0.875rem;
  line-height: 1.25rem;
  font-weight: 500;
  color: var(--color-fd-muted-foreground);
  margin-bottom: 0.5rem;
`;

const Heading = styled.h1`
  font-size: 1.5rem;
  line-height: 2rem;
  font-weight: 700;
  color: var(--color-fd-primary);
  margin-bottom: 0.5rem;
`;

const Description = styled.p`
  color: var(--color-fd-muted-foreground);
  margin-bottom: 1.5rem;
`;

const BackLink = styled(Link)`
  font-size: 0.875rem;
  line-height: 1.25rem;
  background-color: var(--color-fd-primary);
  color: var(--color-fd-primary-foreground);
  border-radius: 9999px;
  font-weight: 500;
  padding: 0.625rem 1.25rem;
  text-decoration: none;
  transition: opacity 150ms ease;

  &:hover {
    opacity: 0.9;
  }
`;

export function meta() {
  return [{ title: `Page Not Found | ${APP_NAME}` }];
}

export default function NotFound() {
  return (
    <HomeLayout {...baseLayoutProps()}>
      <Container>
        <StatusCode>404</StatusCode>
        <Heading>Page Not Found</Heading>
        <Description>The documentation page you are looking for does not exist.</Description>
        <BackLink to={DOCS_ROUTE}>Back to Docs</BackLink>
      </Container>
    </HomeLayout>
  );
}
