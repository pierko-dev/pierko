import { lazy, type ReactNode } from 'react';
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router';

import styled from '@emotion/styled';
import { RootProvider } from 'fumadocs-ui/provider/react-router';

import type { Route } from './+types/root';
import { APP_DESCRIPTION, APP_NAME, OG_IMAGE_URL } from './consts';
import './app.css';

const ErrorMain = styled.main`
  padding: 4rem 1rem 1rem;
  width: 100%;
  max-width: 1400px;
  margin: 0 auto;
`;

const ErrorHeading = styled.h1`
  font-size: 1.5rem;
  line-height: 2rem;
  font-weight: 600;
`;

const ErrorDetails = styled.p`
  margin-top: 0.5rem;
  color: var(--color-fd-muted-foreground);
`;

const ErrorStack = styled.pre`
  width: 100%;
  padding: 1rem;
  margin-top: 1rem;
  overflow-x: auto;
  border-radius: 0.5rem;
  background-color: var(--color-fd-muted);
`;

export const links: Route.LinksFunction = () => [
  { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
  { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
  { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
  {
    rel: 'stylesheet',
    href: 'https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap',
  },
];

const StaticSearchDialog = lazy(() => import('./search-dialog'));

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{APP_NAME}</title>
        <meta property="og:site_name" content={APP_NAME} />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={OG_IMAGE_URL} />
        <meta property="og:image:width" content="1280" />
        <meta property="og:image:height" content="640" />
        <meta property="og:image:alt" content={`${APP_NAME} - ${APP_DESCRIPTION}`} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={OG_IMAGE_URL} />
        <Meta />
        <Links />
      </head>
      <body>
        <RootProvider search={{ SearchDialog: StaticSearchDialog }}>{children}</RootProvider>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

function getErrorDisplay(error: unknown) {
  if (isRouteErrorResponse(error)) {
    return {
      message: error.status === 404 ? '404' : 'Error',
      details:
        error.status === 404
          ? 'The requested page could not be found.'
          : error.statusText || 'An unexpected error occurred.',
      stack: undefined,
    };
  }

  if (import.meta.env.DEV && error instanceof Error) {
    return {
      message: 'Oops!',
      details: error.message,
      stack: error.stack,
    };
  }

  return {
    message: 'Oops!',
    details: 'An unexpected error occurred.',
    stack: undefined,
  };
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const { message, details, stack } = getErrorDisplay(error);

  return (
    <ErrorMain>
      <ErrorHeading>{message}</ErrorHeading>
      <ErrorDetails>{details}</ErrorDetails>
      {stack ? (
        <ErrorStack>
          <code>{stack}</code>
        </ErrorStack>
      ) : null}
    </ErrorMain>
  );
}
