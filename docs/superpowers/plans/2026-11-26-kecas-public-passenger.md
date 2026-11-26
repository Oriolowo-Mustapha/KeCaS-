# KeCaS Public and Passenger Pages Implementation Plan

> **For agentic workers:** Implement after `docs/superpowers/plans/2026-11-26-kecas-frontend-foundation.md`. Do not start product-code work until the user approves the implementation plan and selects an execution method.

**Goal:** Redesign the public route board, booking/feedback desk, and sign-in flow in the approved Campus Wayfinding system without changing their user-visible capabilities.

**Architecture:** Keep the existing route handlers, server-side public data reads, Zod schemas, and browser API client. Restyle the existing React pages and components; use shared route-sequence and shell foundations rather than introducing a new UI package.

**Tech Stack:** Existing Next.js 16.4.6 App Router, React 19.3, TypeScript strict mode, CSS Modules, existing `apiFetch` and server data helpers.

**Spec:** `docs/superpowers/specs/2026-11-26-kecas-frontend-redesign-design.md`

## Global Constraints

- Preserve all current routes, data meanings, role/session behavior, API calls, and error states.
- Use forest green `#173B2D`, sand beige `#EFE6D2`, and electric purple `#9B36E8`; replace the Adire visual language.
- No fabricated fares, routes, notices, testimonials, user counts, or service claims.
- No new dependencies without approval; no backend changes.
- Respect Next.js 16's local docs before changing framework APIs; maintain accessibility, reduced motion, and responsive behavior.

## Review Focus

1. Public API unavailable, malformed, or feature-disabled — honest empty/loading/error states must not imply a fare or route exists; check `/` with missing route/fare/notice data.
2. A route has zero/one/many stops and long names — labels and route sequence remain readable; test route board, category filters, and selected route at desktop and mobile widths.
3. Passenger is signed out or session expires — booking asks for sign-in and preserves a valid `route`/`seats` query selection; test both direct `/book` and return from `/signin`.
4. Booking/feedback submission fails, is busy, or succeeds — errors, disabled state, and confirmation stay associated with the right form; exercise each state without changing the existing API payload.
5. Keyboard, touch, or reduced-motion use — all actions remain operable and focus-visible; verify filter tabs, form controls, and menu at 390px and 320px.

---

## File Map

- Modify `Frontend/src/app/page.tsx` and `Frontend/src/app/page.module.css` for the public home composition.
- Modify `Frontend/src/components/Hero.tsx` and `hero.module.css` for route discovery, filtering, and booking selection.
- Modify `Frontend/src/components/VerifySection.tsx` / `verify.module.css`, `SlipSection.tsx` / `slip.module.css`, `NoticesSection.tsx` / `notices.module.css`, `CtaSection.tsx` / `cta.module.css`, and `Footer.tsx` / `footer.module.css`.
- Modify `Frontend/src/components/Reveal.tsx` only as needed to keep content visible by default and remove decorative scroll-triggered motion; retain a wrapper only where it serves layout.
- Modify `Frontend/src/app/book/page.tsx` and `BookingClient.tsx` for `/book`.
- Modify `Frontend/src/app/signin/page.tsx`, `SignInForm.tsx`, and `signin.module.css` for `/signin`.
- Reuse shared `AppShell`, tokens, and `RouteSequence` from the foundation plan.

## Task 1: Public route board and home sections

**Files:** `Frontend/src/app/page.tsx`, `page.module.css`, `Frontend/src/components/Hero.tsx`, `hero.module.css`, `VerifySection.tsx`, `verify.module.css`, `SlipSection.tsx`, `slip.module.css`, `NoticesSection.tsx`, `notices.module.css`, `CtaSection.tsx`, `cta.module.css`, `Footer.tsx`, `footer.module.css`, `Reveal.tsx`.

**Interfaces:** Keep `Home()` server-rendered with `getRoutes()`, `getFares()`, `getNotices()` and `boardRows()`. Keep the existing `Hero({ rows }: { rows: BoardRow[] | null })` contract. Keep `verifyVehicle()` and all form/API payloads unchanged.

- [ ] Read the relevant Next.js 16 docs under `Frontend/node_modules/next/dist/docs/` before changing server/client boundaries, cache behavior, navigation, or metadata.
- [ ] Replace the old visual language and remove Adire/Olumo imagery used as decorative branding; retain a transport image only if it truthfully represents the product and has an appropriate local asset.
- [ ] Redesign route rows around route code, ordered stops, vehicle category, fare, and the existing “Hold a seat” action; use the shared sequence primitive where it improves comprehension, without implying geographic accuracy.
- [ ] Preserve category filters and the `kecas:select-route` / book-section handoff; ensure no-fare and API-failure states remain truthful.
- [ ] Redesign plate verification, ride instructions, notices, CTA, and footer with the same route vocabulary but distinct information hierarchy; remove repeated scroll-reveal/stagger behavior.
- [ ] Run lint/build. In browser, exercise all route filters, zero routes, missing fare, plate found/unknown/rate-limited/unavailable, notices present/empty, and booking handoff; expected: existing API behavior and copy meaning remain intact.

## Task 2: Passenger booking and feedback desk

**Files:** `Frontend/src/app/book/page.tsx`, `Frontend/src/app/book/BookingClient.tsx`.

**Interfaces:** Keep `BookingClient({ routes, initialRoute?, initialSeats? })`, current `createBooking`, `cancelBooking`, `listMyBookings`, `getAvailability`, and `submitFeedback` calls and their payload shapes.

- [ ] Rebuild the three existing desk states/tabs—book, mine, feedback—using shared controls and clear passenger route/seat context.
- [ ] Keep seat party-size validation, trip ID requirement, booking confirmation code, cancellation rule, and anonymous feedback behavior unchanged.
- [ ] Preserve signed-out behavior and carry valid `route`/`seats` through `/signin` back to `/book`.
- [ ] Run lint/build. In browser, test signed-in/out booking states, preselected route and seats, invalid trip ID, API error, successful request/booking code, own-booking cancellation, feedback error/success, and empty booking history.

## Task 3: Sign-in flow

**Files:** `Frontend/src/app/signin/page.tsx`, `Frontend/src/app/signin/SignInForm.tsx`, `Frontend/src/app/signin/signin.module.css`.

**Interfaces:** Keep `SignInForm({ route?, seats? })`, `login`, `getMe`, and `nextPath` role routing behavior.

- [ ] Restyle the sign-in form and test-account quick-fill controls without changing the seeded account emails or authentication flow.
- [ ] Preserve role-based destination logic and the passenger booking query string.
- [ ] Use visible labels, `autocomplete="email"` / `autocomplete="current-password"`, field-local errors, disabled/busy state, and clear focus indicators.
- [ ] Run lint/build. In browser, verify invalid credentials, existing signed-in redirect, passenger and staff destinations, and route/seat return from booking.

## Task 4: Public/passenger verification

- [ ] Run `cd Frontend && npm run lint` and `npm run build`; expected: both pass.
- [ ] Inspect `/`, `/book`, and `/signin` at 1440px, 768px, 390px, and 320px; no horizontal overflow, clipped controls, or text below usable size.
- [ ] Verify keyboard-only operation and reduced-motion preference; content must remain visible without reveal animations.
- [ ] Note any live API or feature-flag state that could not be exercised; do not fake a successful result.
