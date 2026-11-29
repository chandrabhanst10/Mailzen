import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN;
if (dsn !== undefined && dsn.trim() !== '') {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    // Never send user info, cookies, headers, query strings or bodies to Sentry.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: 0,
  });
}
