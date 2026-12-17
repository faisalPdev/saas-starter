import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { errorHandler, notFoundHandler } from "./core/errors/error-handler";
import { validationHook } from "./core/http/openapi";
import { rateLimit } from "./core/middleware/rate-limit";
import { requestLogger } from "./core/middleware/request-logger";
import { services } from "./core/middleware/services";
import type { AppEnv } from "./core/types/env";
import { type AppDependencies, defaultDependencies } from "./dependencies";
import { authRoutes } from "./modules/auth";
import { healthRoutes } from "./modules/health";
import { profileRoutes } from "./modules/profile";
import { projectsRoutes } from "./modules/projects";
import { usersRoutes } from "./modules/users";
import { webhooksRoutes } from "./modules/webhooks";

export const API_PREFIX = "/api/v1";

export function createApp(deps: AppDependencies = defaultDependencies) {
  const app = new OpenAPIHono<AppEnv>({ defaultHook: validationHook });

  app.use("*", requestId({ headerName: "X-Request-Id" }));
  app.use(
    "*",
    secureHeaders({
      // API responses are JSON; the docs route relaxes this for Swagger UI.
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      crossOriginResourcePolicy: "same-site",
    }),
  );
  // CORS is only needed in split deployment mode (frontend served from another origin).
  app.use("/api/*", async (c, next) => {
    const origins = (c.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean);
    if (origins.length === 0) return next();
    return cors({
      origin: origins,
      allowHeaders: ["Authorization", "Content-Type", "X-Request-Id"],
      exposeHeaders: ["X-Request-Id", "Retry-After"],
      maxAge: 600,
    })(c, next);
  });
  app.use("/api/*", services(deps));
  app.use("/api/*", requestLogger);
  app.use("/api/*", rateLimit({ prefix: "api", limit: 300, windowSeconds: 60 }));
  app.use(`${API_PREFIX}/webhooks/*`, rateLimit({ prefix: "webhooks", limit: 120, windowSeconds: 60 }));

  const routes = app
    .route(`${API_PREFIX}/health`, healthRoutes)
    .route(`${API_PREFIX}/auth`, authRoutes)
    .route(`${API_PREFIX}/profile`, profileRoutes)
    .route(`${API_PREFIX}/projects`, projectsRoutes)
    .route(`${API_PREFIX}/users`, usersRoutes)
    .route(`${API_PREFIX}/webhooks`, webhooksRoutes);

  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
    description: "Supabase access token",
  });
  app.doc31(`${API_PREFIX}/openapi.json`, {
    openapi: "3.1.0",
    info: { title: "SaaS Starter API", version: "1.0.0" },
  });
  app.get(
    "/api/docs",
    async (c, next) => {
      if (c.env.ENVIRONMENT === "production") return notFoundHandler(c);
      await next();
      // Swagger UI loads its assets from a CDN.
      c.res.headers.set(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https:",
      );
    },
    swaggerUI({ url: `${API_PREFIX}/openapi.json` }),
  );

  app.notFound(notFoundHandler);
  app.onError(errorHandler);
  return routes;
}

export type AppType = ReturnType<typeof createApp>;
