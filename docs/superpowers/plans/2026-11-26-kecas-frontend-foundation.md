# KeCaS Frontend Foundations Implementation Plan

> **For agentic workers:** Follow the reviewed design brief. Implement this foundation before the public/passenger and operations plans. Do not start product-code work until the user also approves this implementation plan and selects an execution method.

**Goal:** Establish the approved Campus Wayfinding visual foundation and reusable, truthful route-sequence primitive for every KeCaS frontend page.

**Architecture:** Keep the existing Next.js/React application structure and CSS Modules. Define the palette, typography, focus, motion, and common shell in existing styles; add one typed route-sequence component based only on the API's ordered stops, not geographic coordinates.

**Tech Stack:** Next.js 16.4.6, React 19.3, TypeScript strict mode, CSS Modules, existing Zod validation and API client.

**Spec:** `docs/superpowers/specs/2026-11-26-kecas-frontend-redesign-design.md`

## Global Constraints

- Cover all existing public, passenger, sign-in, and staff routes; keep their current behavior and API-backed data.
- Use forest green `#173B2D`, sand beige `#EFE6D2`, and electric purple `#9B36E8`.
- Replace the Adire visual language; keep the KeCaS name.
- Preserve the existing Next.js/React/CSS approach and do not add dependencies without approval.
- Do not change backend contracts, invent capabilities or claims, or present illustrative data as live.
- Include responsive layouts, visible keyboard focus, reduced-motion behavior, readable contrast, and clear states.
- Staff navigation and request guards must use the backend's existing permission codes; server-side authorization remains authoritative.

## Review Focus

1. A route response is unavailable or malformed — the UI must not invent a route or fare; exercise the route helper's failure path and the diagram's honest empty state.
2. A route has zero, one, or many stops, or a long stop label — the sequence must remain ordered and legible; exercise those states in the route component.
3. A custom role has only one relevant capability — the nav must not imply access it does not have; manually verify the seeded role matrix and independent permission combinations.
4. Viewport narrows to 390px or 320px and a route has many stops — no horizontal page overflow or unreadable shrunk map; verify at both widths.
5. A user navigates by keyboard or requests reduced motion — focus remains visible and content stays available without scroll-triggered reveal; verify tab order and reduced-motion emulation.

---

## File Map

- Modify `Frontend/src/app/globals.css`: global color/type/spacing/focus/motion tokens and base elements.
- Modify `Frontend/src/components/app/framed-sheet.module.css`: shared operations/passenger shell and common control styles.
- Modify `Frontend/src/components/app/AppShell.tsx`: semantic navigation state, current-page indication, and responsive menu behavior.
- Modify `Frontend/src/components/app/useStaffSession.ts`: permission-correct navigation entries.
- Modify `Frontend/src/lib/app-api.ts`: validated anonymous route read for the staff overview.
- Create `Frontend/src/components/RouteSequence.tsx` and `Frontend/src/components/route-sequence.module.css`: accessible schematic ordered-stop visualization.
- Do not change `Backend/` or add packages.

## Task 1: Shared color, type, and interaction foundation

**Files:** `Frontend/src/app/globals.css`, `Frontend/src/components/app/framed-sheet.module.css`; inspect `Frontend/src/app/layout.tsx` before changing any font loading.

**Interfaces:** Existing page class names and API behavior stay intact. Pages consume the shared CSS tokens and existing `.button`/shell class contracts.

- [ ] Read the relevant Next.js 16 guide under `Frontend/node_modules/next/dist/docs/` before touching any framework-specific layout or font API.
- [ ] Replace the old indigo/amber theme tokens with the three approved role colors and semantic success/warning/error colors; keep status meaning explicit in text as well as color.
- [ ] Establish a consistent type scale, spacing rhythm, control sizes, table surfaces, visible `:focus-visible`, and reduced-motion rules in the existing stylesheets.
- [ ] Remove decorative scroll-reveal and stagger styling; keep content visible by default and use motion only for direct interaction feedback.
- [ ] Run `cd Frontend && npm run lint` and `npm run build`; expected: both pass with no missing CSS module classes.
- [ ] In browser, compare `/` and `/app` at 1440px and 390px; confirm the palette reads as the approved wayfinding direction and no content is hidden by entrance motion.

## Task 2: Staff shell and permission-correct navigation

**Files:** `Frontend/src/components/app/AppShell.tsx`, `Frontend/src/components/app/useStaffSession.ts`, `Frontend/src/components/app/framed-sheet.module.css`.

**Interfaces:** Keep `AppShell({ scopeLabel, nav, user, children })` and `NavItem { href, label, badge? }`; `useStaffSession()` continues to return `{ user, loading, nav }`.

- [ ] Update the navigation markup to use one named `<nav>`, expose the current page with `aria-current="page"`, and provide a labeled mobile toggle with visible open/closed state.
- [ ] Correct link guards to existing server permission codes: fleet/fare links use `vehicles:view`, `fares:propose`, or `network:manage`; notices uses `trips:manage` or `bookings:manage`; bookings uses `bookings:manage` or `payments:record`; reports uses `reports:view` or `users:manage`.
- [ ] Keep public board, sign-in/out, and account actions in the existing shell; do not make a client-side permission check a substitute for API authorization.
- [ ] Run lint/build. In the seeded test accounts, inspect ADMIN, MANAGER, OPERATOR, DRIVER, and PASSENGER nav states; expected: each sees only the pages supported by its real permissions, while common passenger links remain available.
- [ ] At 390px, open and close the navigation by keyboard and pointer; expected: focus is visible, the current page is identified, and the menu does not cover the page without an accessible close path.

## Task 3: Validated public route read and schematic stop-sequence component

**Files:** `Frontend/src/lib/app-api.ts`, `Frontend/src/lib/schemas.ts` (read-only unless a type export is needed), create `Frontend/src/components/RouteSequence.tsx` and `Frontend/src/components/route-sequence.module.css`.

**Interfaces:**

```ts
export function getPublicRoutes(): Promise<ApiResult<Route[]>>;

export interface RouteSequenceProps {
  route: Pick<Route, "code" | "name" | "stops">;
  orientation?: "horizontal" | "vertical";
  selectedStopCode?: string;
  compact?: boolean;
}
```

`RouteSequence` renders stops in ascending `seq` order with stop code/name and `minsFromStart`; it is a schematic, not a geographic map. It has a clear no-stops state and does not fabricate times or distances.

- [ ] Add `getPublicRoutes()` using the existing `apiFetch` and `routesResponseSchema`; preserve API errors and return a clear validation failure for malformed data.
- [ ] Build `RouteSequence` with semantic text labels and a non-color-only selected state; keep its narrow layout legible and avoid presenting geometry as actual geography.
- [ ] Run lint/build. In browser, verify a route with multiple stops reads in sequence, a no-stop route displays its honest fallback, and a long stop name wraps or truncates accessibly without page overflow.
- [ ] Verify `getPublicRoutes()` does not require a staff session and an unavailable backend yields an error/empty state rather than invented routes.

## Task 4: Foundation verification

**Files:** no product-code changes unless a failure is found.

- [ ] Start the existing backend/frontend using repository instructions; do not add packages or alter environment secrets.
- [ ] Run `cd Frontend && npm run lint` and `npm run build`; expected: both exit successfully.
- [ ] Inspect browser at 1440px, 768px, 390px, and 320px for root overflow, legible controls, keyboard focus, and reduced-motion behavior.
- [ ] Record any unavailable API-backed state; do not replace it with fabricated production claims.
