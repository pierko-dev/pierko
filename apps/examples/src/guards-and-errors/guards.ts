import { ForbiddenError, type PierkoGuard, UnauthorizedError } from 'pierko';

const VALID_API_KEYS = new Set(['demo-key', 'admin-key']);

const TOKEN_ROLES: Readonly<Record<string, ReadonlyArray<string>>> = {
  'user-token': ['viewer'],
  'editor-token': ['viewer', 'editor'],
  'admin-token': ['viewer', 'editor', 'admin'],
};

const getToken = (request?: Request) => {
  const header = request?.headers.get('authorization');

  if (!header?.startsWith('Bearer ')) {
    return undefined;
  }

  return header.slice('Bearer '.length).trim();
};

/**
 * Global guard (configured in `defaults.guards`): runs on every action across REST and GraphQL.
 */
export const requireApiKey: PierkoGuard = ({ request }) => {
  const apiKey = request?.headers.get('x-api-key');

  if (!apiKey || !VALID_API_KEYS.has(apiKey)) {
    throw new UnauthorizedError('Missing or invalid x-api-key header (try "demo-key").');
  }
};

/**
 * Resolver-level guard: runs after global guards for every action on `NoteResolver`.
 */
export const requireAuthenticated: PierkoGuard = ({ request }) => {
  const token = getToken(request);

  if (!token || !(token in TOKEN_ROLES)) {
    throw new UnauthorizedError(
      'Missing or invalid Bearer token (try "user-token", "editor-token", or "admin-token").',
    );
  }
};

/**
 * Action-level guard factory: runs after global and resolver guards.
 */
export const requireRole = (role: 'viewer' | 'editor' | 'admin'): PierkoGuard => {
  return ({ actionName, request }) => {
    const token = getToken(request);
    const roles = token ? TOKEN_ROLES[token] : undefined;

    if (!roles?.includes(role)) {
      throw new ForbiddenError(`Action "${actionName}" requires the "${role}" role.`, {
        details: { requiredRole: role, actualRoles: roles ?? [] },
      });
    }
  };
};
