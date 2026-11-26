import { routesResponseSchema, type Route } from "./schemas.ts";

export function parsePublicRoutes(response: unknown): Route[] | null {
  const parsed = routesResponseSchema.safeParse(response);
  return parsed.success ? parsed.data.items : null;
}
