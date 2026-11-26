# KeCaS Staff Operations Pages Implementation Plan

> **For agentic workers:** Implement after `docs/superpowers/plans/2026-11-26-kecas-frontend-foundation.md`. Do not start product-code work until the user approves the implementation plan and selects an execution method.

**Goal:** Redesign the six staff operations pages so dispatch and booking review are quickest to complete, while every existing fleet, fare, notice, report, and account action remains available to its authorized role.

**Architecture:** Keep current route pages and command/query API calls. Recompose them around the shared Campus Wayfinding shell and style system, with real route/stop/vehicle/booking states and familiar web controls. The route sequence is schematic and based only on ordered stops, not actual geography.

**Tech Stack:** Existing Next.js 16.4.6 App Router, React 19.3, TypeScript strict mode, CSS Modules, and `Frontend/src/lib/app-api.ts`.

**Spec:** `docs/superpowers/specs/2026-11-26-kecas-frontend-redesign-design.md`

## Global Constraints

- Cover `/app`, `/app/dispatch`, `/app/bookings`, `/app/fleet`, `/app/notices`, `/app/reports`, and `/app/account`.
- Use forest green `#173B2D`, sand beige `#EFE6D2`, and electric purple `#9B36E8`; do not retain the old Adire visual language.
- Preserve API methods, state transitions, server authorization, and feature-flag behavior; no backend changes.
- Match frontend role guards to existing server permissions; the UI is not a security boundary.
- Do not invent live operational data or add dependencies without approval.
- Maintain keyboard access, readable status text, responsive tables/forms, and reduced-motion support.

## Review Focus

1. Role has only some capabilities — data fetching and controls must match the endpoint's real permission; verify ADMIN, MANAGER, OPERATOR, DRIVER, PASSENGER and a mixed/custom capability set.
2. A gated module is disabled or an API request returns 401/403/404 — display the existing honest state and do not show fake rows; verify booking, payment, feedback, and notice-disabled behavior where available.
3. Queue/table contains many rows, long names, or status text — remain scanable without clipping; exercise at 1440px, 768px, 390px, and 320px.
4. A staff action is busy, invalid, rejected, or succeeds — keep its message and disabled state with that action; verify create/schedule/confirm/reject/status/publish/review actions without changing payloads.
5. Staff member has no linked driver or the requested resource is missing — preserve backend ownership/permission errors; verify driver self-service and no-data states rather than implying the action succeeded.

---

## File Map

- Modify `Frontend/src/app/app/page.tsx` for operations overview and dispatch-priority composition.
- Modify `Frontend/src/app/app/dispatch/page.tsx` for trips and shifts.
- Modify `Frontend/src/app/app/bookings/page.tsx` for booking decisions and the record-only payment ledger.
- Modify `Frontend/src/app/app/fleet/page.tsx` for vehicles, drivers, and fares.
- Modify `Frontend/src/app/app/notices/page.tsx` for notices and feedback.
- Modify `Frontend/src/app/app/reports/page.tsx` for reports, CSV exports, and audit/user capabilities already present.
- Modify `Frontend/src/app/app/account/page.tsx` for session permissions and password change.
- Modify `Frontend/src/components/app/framed-sheet.module.css` only for shared styles not already established by the foundation plan; avoid unrelated component/file restructuring.
- Use `Frontend/src/components/app/AppShell.tsx`, `useStaffSession.ts`, and `Frontend/src/components/RouteSequence.tsx` from the foundation plan.

## Task 1: Operations overview and dispatch workflow

**Files:** `Frontend/src/app/app/page.tsx`, `Frontend/src/app/app/dispatch/page.tsx`, `Frontend/src/lib/app-api.ts`.

**Interfaces:** Keep existing page exports and API function contracts. Use `getPublicRoutes(): Promise<ApiResult<Route[]>>` from the foundation plan to source ordered stop names; do not add a geographic map endpoint or change the backend.

- [ ] Read the relevant Next.js 16 docs under `Frontend/node_modules/next/dist/docs/` before changing framework-specific route/client behavior.
- [ ] Reshape `/app` around trips and booking requests needing attention, with fleet and shift summaries subordinate; keep `listTrips`/`listMyTrips`, `listBookings`, `listShifts`, and `getAvailability` permission behavior.
- [ ] Add the schematic `RouteSequence` for a route represented by actual public route data, label it as a route sequence rather than a geographic map, and show an honest fallback when route data is unavailable.
- [ ] Reshape dispatch tabs, scheduled-trip form, trip actions, driver check-in form, and shift list while preserving `createTrip`, `startTrip`, `completeTrip`, `cancelTrip`, `checkInShift`, and `checkOutShift` payloads and handler-level ownership limits.
- [ ] Correct stale checks: vehicle/driver listing uses `vehicles:view`; routes listing uses `network:manage`; trip scheduling/actions use `trips:manage`; delegated check-in uses `drivers:checkin`.
- [ ] Run lint/build. In browser, verify manager scheduling and booking summaries, operator fleet/check-in view, driver own trips/shift actions, passenger no-permission state, and API error/success messages.

## Task 2: Booking decisions and payment ledger

**Files:** `Frontend/src/app/app/bookings/page.tsx`.

**Interfaces:** Keep `listBookings`, `confirmBooking`, `rejectBooking`, `completeBooking`, `noShowBooking`, `listPayments`, and `recordPayment` contracts unchanged.

- [ ] Make pending booking decisions the primary work area, with status tabs/filters and a selected booking detail that clearly shows trip, stops, party size, and available actions.
- [ ] Keep confirmation/rejection/no-show/completion states explicit; label payment records as a record-only ledger, not checkout or money movement.
- [ ] Preserve `bookings:manage` and `payments:record` visibility and data-fetch guards.
- [ ] Run lint/build. In browser, test requested, confirmed, no-show, and empty booking states; confirm/reject errors; payment recorded/voided states; and a role with payments but no booking-management permission.

## Task 3: Fleet, driver, and fare work

**Files:** `Frontend/src/app/app/fleet/page.tsx`.

**Interfaces:** Keep current `listVehicles`, `listDrivers`, `listFaresAdmin`, `listRoutesAdmin`, `changeVehicleStatus`, `proposeFare`, `submitFare`, `approveFare`, and `rejectFare` contracts.

- [ ] Recompose the existing vehicles/drivers/fares sections without changing form fields, licence masking, fare lifecycle, or status semantics.
- [ ] Separate data/action guards by actual endpoint permission: vehicle/driver reads `vehicles:view`; vehicle/driver writes `vehicles:manage`; route reads `network:manage`; fare list/propose/submit `fares:propose`; approve/reject `fares:approve`.
- [ ] Keep electric purple for the selected route/primary action, while status meaning remains conveyed by text and semantic state styling.
- [ ] Run lint/build. In browser, test each seeded role and a role with proposal-only versus approval-only permission; verify no hidden request still calls a forbidden endpoint.

## Task 4: Notices, feedback, reports, audit, and account

**Files:** `Frontend/src/app/app/notices/page.tsx`, `reports/page.tsx`, `account/page.tsx`.

**Interfaces:** Keep current `createNotice`, `publishNotice`, `expireNotice`, `listFeedback`, `reviewFeedback`, report getters/CSV URLs, `listAuditEvents`, `getMe`, and `changePassword` contracts.

- [ ] Redesign notice lifecycle and feedback triage with clear audience/status labels; correct notice management guard to `trips:manage`, feedback review/list to `bookings:manage`.
- [ ] Preserve report filters/export behavior and `reports:view`; keep audit/user access behind `users:manage`.
- [ ] Redesign account identity, roles, permissions, and password-change form without changing session security.
- [ ] Run lint/build. In browser, test module-disabled response, notice draft/publish/expire, feedback review, report JSON/CSV paths, audit/user visibility, password validation/error/success.

## Task 5: Operations verification

- [ ] Run `cd Frontend && npm run lint` and `npm run build`; expected: both pass.
- [ ] Inspect every staff route at 1440px, 768px, 390px, and 320px; no horizontal page overflow, clipped tables, inaccessible actions, or unreadable stop labels.
- [ ] Verify keyboard-only operation, visible focus, and reduced-motion behavior.
- [ ] Confirm staff navigation matches actual permissions and backend responses remain the authority; record live API/module-flag states that could not be exercised.
