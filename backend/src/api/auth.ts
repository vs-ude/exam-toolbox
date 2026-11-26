import { Context } from '@hono/hono';
import {
  createRoute,
  defineOpenAPIRoute,
  OpenAPIHono,
  RouteConfig,
  z,
} from '@hono/zod-openapi';

import { authenticate } from '../services/auth.ts';
import { getConfig } from '../config/mod.ts';
import { getOrCreateDb } from '../services/mod.ts';
import { AppEnv } from '../types/context.ts';
import { HandlerResult, HttpError } from '../types/handler.ts';
import { handle } from './helpers.ts';
import {
  ErrorSchema,
  GroupStubSchema,
  LoginBodySchema,
  LoginResponseSchema,
  MessageSchema,
  UserStubSchema,
} from './schemas.ts';

export function configureAuthRouter(): OpenAPIHono<AppEnv> {
  const validateRoute = defineOpenAPIRoute<RouteConfig, AppEnv>({
    route: createRoute({
      method: 'get',
      path: '/validate',
      tags: ['Auth'],
      summary: 'Validate',
      description: 'Validate the JWT token and do nothing else.',
      security: [],
      responses: {
        200: {
          description: 'Authentication successful',
        },
        401: {
          description: 'Authentication failed',
        },
      },
    }),
    handler: c => handle(c, () => success(c)),
  });

  const loginRoute = defineOpenAPIRoute<RouteConfig, AppEnv>({
    route: createRoute({
      method: 'post',
      path: '/login',
      tags: ['Auth'],
      summary: 'Authenticate',
      description:
        'Authenticate with LDAP credentials. Returns a JWT and also sets it as an HTTP-only cookie.',
      security: [],
      request: {
        body: {
          content: { 'application/json': { schema: LoginBodySchema } },
          required: true,
        },
      },
      responses: {
        200: {
          content: { 'application/json': { schema: LoginResponseSchema } },
          description: 'Authentication successful',
        },
        400: {
          content: { 'application/json': { schema: ErrorSchema } },
          description: 'Missing or invalid credentials',
        },
        401: {
          content: { 'application/json': { schema: ErrorSchema } },
          description: 'Authentication failed',
        },
      },
    }),
    handler: c => handle(c, () => login(c)),
  });

  const logoutRoute = defineOpenAPIRoute<RouteConfig, AppEnv>({
    route: createRoute({
      method: 'post',
      path: '/logout',
      tags: ['Auth'],
      summary: 'Logout',
      description: 'Noop.',
      security: [{ Bearer: [] }],
      responses: {
        200: {
          content: { 'application/json': { schema: MessageSchema } },
          description: 'Logged out successfully',
        },
      },
    }),
    handler: c => handle(c, () => logout(c)),
  });

  const validateFileRoute = defineOpenAPIRoute<RouteConfig, AppEnv>({
    route: createRoute({
      method: 'get',
      path: '/validate/file',
      tags: ['Auth'],
      summary: 'Validate file access for Caddy forward-auth',
      description:
        'Endpoint for a reverse proxy forward-auth to validate JWT tokens for uploaded file access. If both query param and header field are provided, the query param takes precedence.',
      security: [{ Bearer: [] }],
      request: {
        query: z.object({
          f: z.string().optional().openapi({
            example: 'uploads/hashofareallybigimage.png',
            description: 'The path of the file to validate access for.',
          }),
        }),
        headers: z.object({
          'x-forwarded-uri': z.string().optional().openapi({
            example: 'uploads/hashofareallybigimage.png',
            description: 'The path of the file to validate access for.',
          }),
        }),
      },
      responses: {
        200: {
          description: 'Access to the requested asset granted',
        },
        401: {
          description: 'Authentication failed',
        },
        403: {
          description:
            'Forbidden: the user lacks the required rights or the requested path is not a known uploaded asset',
        },
      },
    }),
    handler: c => handle(c, () => validateFileAccess(c)),
  });

  const entitiesRoute = defineOpenAPIRoute<RouteConfig, AppEnv>({
    route: createRoute({
      method: 'get',
      path: '/entities',
      tags: ['Auth'],
      summary: 'List users and groups',
      description: 'Returns stubs for all active users and configured groups.',
      security: [{ Bearer: [] }],
      responses: {
        200: {
          content: {
            'application/json': {
              schema: z.object({
                users: z.array(UserStubSchema),
                groups: z.array(GroupStubSchema),
              }),
            },
          },
          description: 'Users and groups',
        },
      },
    }),
    handler: c => handle(c, () => getUsersAndGroups()),
  });

  // ── Router ────────────────────────────────────────────────────────────────────

  const router = new OpenAPIHono<AppEnv>();

  router.openapiRoutes([
    validateRoute,
    loginRoute,
    logoutRoute,
    validateFileRoute,
    entitiesRoute,
  ]);

  return router;
}

// ── Handlers ──────────────────────────────────────────────────────────────────

// The actual validation is done by middleware
function success(_: Context<AppEnv>): HandlerResult {
  return { kind: 'json', status: 200, body: null };
}

/**
 * Validates file access for Caddy forward-auth.
 *
 * The JWT itself is verified by the middleware. On top of that, this
 * handler authorizes the requested asset: the user needs content-access
 * rights (admin or full groups, mirroring the checkAccess middleware) and
 * the requested path must be a known uploaded asset, i.e. have an
 * association in the file tracker database collection.
 *
 * The requested path is taken from the `f` query parameter if present,
 * otherwise from the `X-Forwarded-Uri` header set by Caddy's forward_auth.
 */
async function validateFileAccess(c: Context<AppEnv>): Promise<HandlerResult> {
  const user = c.get('jwtPayload');
  if (!user) {
    throw new HttpError(401, 'Unauthorized');
  }

  const rawPath = c.req.query('f') ?? c.req.header('x-forwarded-uri') ?? '';
  const requestedPath = rawPath.split('?')[0].replace(/^\/+/, '');

  // Only files directly below uploads/ with a plain file name are valid
  // asset requests. This also rejects path traversal attempts.
  if (!/^uploads\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(requestedPath)) {
    console.warn('[Caddy Forward-Auth] Rejected invalid path:', rawPath);
    throw new HttpError(403, 'Forbidden');
  }

  const config = getConfig();
  const allowedGroups = config.auth.ldap.groups.admin.concat(
    config.auth.ldap.groups.full,
  );
  if (user.groups.filter(g => allowedGroups.includes(g)).length === 0) {
    console.warn(
      '[Caddy Forward-Auth] Rejected user without rights:',
      user.sub,
    );
    throw new HttpError(403, 'Forbidden');
  }

  const db = await getOrCreateDb();
  const entry = await db.getFileTrackerByPath(requestedPath);
  if (!entry) {
    console.warn('[Caddy Forward-Auth] Rejected unknown asset:', requestedPath);
    throw new HttpError(403, 'Forbidden');
  }

  return { kind: 'json', status: 200, body: null };
}

async function login(c: Context<AppEnv>): Promise<HandlerResult> {
  const body = await c.req.json();
  const { username, password } = body ?? {};

  if (typeof username !== 'string' || typeof password !== 'string') {
    throw new HttpError(400, 'username and password are required');
  }

  let token: string;
  try {
    token = await authenticate(username, password);
  } catch (err) {
    if (Deno.env.get('NODE_ENV') === 'development') {
      throw err;
    }
    throw new HttpError(401, 'authentication unsuccessful');
  }

  return { kind: 'json', status: 200, body: { token } };
}

/**
 * This is a no-op route since 'logging out' is done by clearing the auth_token on the client side.
 */
function logout(_: Context<AppEnv>): HandlerResult {
  return { kind: 'json', status: 200, body: { message: 'Logged out' } };
}

async function getUsersAndGroups(): Promise<HandlerResult> {
  const db = await getOrCreateDb();
  const users = await db.getAllUserStubs();
  const groups = await db.getGroups();
  return { kind: 'json', status: 200, body: { users: users, groups } };
}
