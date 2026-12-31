import { Link } from 'react-router';

import styled from '@emotion/styled';
import { HomeLayout } from 'fumadocs-ui/layouts/home';

import { APP_DESCRIPTION, APP_NAME, DOCS_ROUTE, SITE_URL } from '../consts';
import { baseLayoutProps } from '../layout-props';

const Hero = styled.div`
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  flex: 1;
`;

const Logo = styled.img`
  width: 28rem;
  max-width: 100%;
  height: auto;
  margin-bottom: 5rem;
`;

const Title = styled.h1`
  font-size: 4rem;
  line-height: 1.1;
  letter-spacing: -0.025em;
  font-weight: 700;
  color: var(--color-fd-primary);
  margin-bottom: 1rem;
`;

const Description = styled.p`
  color: var(--color-fd-muted-foreground);
  max-width: 48rem;
  margin-bottom: 1.5rem;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
`;

const PrimaryLink = styled(Link)`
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

const SecondaryLink = styled(Link)`
  font-size: 0.875rem;
  line-height: 1.25rem;
  border: 1px solid color-mix(in srgb, var(--color-fd-primary) 40%, var(--color-fd-border));
  color: var(--color-fd-primary);
  border-radius: 9999px;
  font-weight: 500;
  padding: 0.625rem 1.25rem;
  text-decoration: none;
  transition:
    background-color 150ms ease,
    border-color 150ms ease;

  &:hover {
    background-color: color-mix(in srgb, var(--color-fd-primary) 10%, transparent);
    border-color: var(--color-fd-primary);
  }
`;

export function meta() {
  return [
    { title: APP_NAME },
    { name: 'description', content: APP_DESCRIPTION },
    { property: 'og:title', content: APP_NAME },
    { property: 'og:description', content: APP_DESCRIPTION },
    { property: 'og:url', content: SITE_URL },
  ];
}

export default function Home() {
  return (
    <HomeLayout {...baseLayoutProps()}>
      <Hero>
        <Logo src="/logo.svg" alt={`${APP_NAME} logo`} width={457} height={172} />
        <Title>{APP_NAME}</Title>
        <Description>
          The lightweight Node.js framework that gets out of your way.
          <br />
          Define entities, trait-composed actions, and resolvers once for REST and GraphQL.
        </Description>
        <Actions>
          <PrimaryLink to={DOCS_ROUTE}>Read the Docs</PrimaryLink>
          <SecondaryLink to={`${DOCS_ROUTE}/getting-started`}>Getting Started</SecondaryLink>
        </Actions>
      </Hero>
    </HomeLayout>
  );
}
