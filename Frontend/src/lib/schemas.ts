import { z } from "zod";

/**
 * Boundary validation for every KeCaS API response (the KeCaS rule: validate
 * external input at the boundary). Schemas mirror the backend's anonymous
 * response records in kecas.application (public_ and notices).
 */

export const routeStopSchema = z.object({
  stopCode: z.string(),
  stopName: z.string(),
  seq: z.number().int(),
  minsFromStart: z.number().int(),
});

export const routeSchema = z.object({
  code: z.string(),
  name: z.string(),
  category: z.enum(["KEKE", "CAB", "SHUTTLE"]),
  description: z.string().nullable(),
  stops: z.array(routeStopSchema),
});

export const routesResponseSchema = z.object({
  items: z.array(routeSchema),
});

export const fareItemSchema = z.object({
  scope: z.string(),
  routeCode: z.string().nullable(),
  category: z.string().nullable(),
  fromZoneCode: z.string().nullable(),
  toZoneCode: z.string().nullable(),
  amountKobo: z.number().int(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable(),
  updatedAtUtc: z.string().nullable(),
  locationLabel: z.string().nullable().optional(),
});

export const faresResponseSchema = z.object({
  items: z.array(fareItemSchema),
});

export const noticeSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  category: z.enum(["GENERAL", "SERVICE", "SCHEDULE", "ROUTE"]),
  publishAtUtc: z.string(),
  expiresAtUtc: z.string().nullable(),
});

export const noticesResponseSchema = z.object({
  asOfUtc: z.string(),
  items: z.array(noticeSchema),
});

export const reportTableSchema = z
  .object({
    report: z.string(),
    generatedAtUtc: z.string(),
    columns: z.array(z.string()),
    rows: z.array(z.array(z.unknown())),
  })
  .superRefine((table, context) => {
    table.rows.forEach((row, rowIndex) => {
      if (row.length !== table.columns.length) {
        context.addIssue({
          code: "custom",
          path: ["rows", rowIndex],
          message: "Each report row must match the declared columns.",
          input: row,
        });
      }
    });
  });

/** FR-22: the plate check returns minimal fields only (NFR-05). */
export const vehicleSchema = z.object({
  vehicleCode: z.string(),
  plateNumber: z.string(),
  category: z.string(),
  operatorName: z.string(),
  driverFirstName: z.string().nullable(),
});

/** RFC 7807 problem+json, with the KeCaS `code` and `fields` extensions. */
export const problemSchema = z.object({
  title: z.string().optional(),
  detail: z.string().optional(),
  code: z.string().optional(),
  fields: z.record(z.string(), z.array(z.string())).optional(),
});

export type RouteStop = z.infer<typeof routeStopSchema>;
export type Route = z.infer<typeof routeSchema>;
export type RoutesResponse = z.infer<typeof routesResponseSchema>;
export type FareItem = z.infer<typeof fareItemSchema>;
export type Notice = z.infer<typeof noticeSchema>;
export type Vehicle = z.infer<typeof vehicleSchema>;
export type ReportTable = z.infer<typeof reportTableSchema>;

/**
 * The route board joins routes with their published fare. A fare may be a
 * flat route fare or a zone-pair fare for the route's category; when nothing
 * is published the board says so instead of inventing an amount.
 */
export type BoardRow = {
  route: Route;
  fareKobo: number | null;
  fareLabel: string | null;
};

export function fareForRoute(
  fares: FareItem[],
  route: Route,
): { fareKobo: number; fareLabel: string } | null {
  const flat = fares.find(
    (f) => f.scope === "route" && f.routeCode === route.code,
  );
  if (flat) {
    return { fareKobo: flat.amountKobo, fareLabel: route.code };
  }

  const zoned = fares.find(
    (f) =>
      f.scope === "zones" &&
      f.category === route.category &&
      f.fromZoneCode !== null &&
      f.toZoneCode !== null,
  );
  if (zoned && zoned.fromZoneCode && zoned.toZoneCode) {
    return {
      fareKobo: zoned.amountKobo,
      fareLabel: `${zoned.fromZoneCode} to ${zoned.toZoneCode}`,
    };
  }

  return null;
}

export function boardRows(
  routes: Route[],
  fares: FareItem[],
): BoardRow[] {
  return routes.map((route) => {
    const fare = fareForRoute(fares, route);
    return {
      route,
      fareKobo: fare?.fareKobo ?? null,
      fareLabel: fare?.fareLabel ?? null,
    };
  });
}

/** Kobo → "₦500" / "₦120". */
export function naira(amountKobo: number): string {
  return `₦${(amountKobo / 100).toLocaleString("en-NG")}`;
}
