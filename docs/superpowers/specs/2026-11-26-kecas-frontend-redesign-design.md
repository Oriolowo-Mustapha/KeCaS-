# KeCaS Frontend Redesign — Design Brief

**Status:** Awaiting user approval  
**Scope:** All current frontend routes  
**Primary operating task:** Staff dispatch and booking review  
**Platform and stack:** Existing Next.js 16.4.6 / React 19 web app; keep the existing API client and backend.

## Intent

Replace the current Adire-inspired visual language with a distinctive campus-transit wayfinding system. The redesign should feel made for KeCaS and FUNAAB campus transport—not like a generic generated dashboard—while making dispatch and booking work quickest for staff. Public and passenger pages remain part of the same product, but use a welcoming hierarchy rather than inheriting the staff console’s density.

## Confirmed decisions

- Cover **every existing page**: `/`, `/book`, `/signin`, `/app`, `/app/account`, `/app/bookings`, `/app/dispatch`, `/app/fleet`, `/app/notices`, and `/app/reports`.
- Visual world: **Campus Wayfinding**, chosen from the direction board.
- Palette from the selected sketch: forest green `#173B2D`, sand beige `#EFE6D2`, electric purple `#9B36E8`.
- Replace, rather than preserve, Adire visual motifs and the prior visual language. Keep the **KeCaS** name.
- Make staff dispatch and booking review the most efficient recurring workflow.
- Use code-led implementation. The selected HTML sketch at `.impeccable/mocks/decision/assigned.html` is the operations overview composition reference.
- Check 21st.dev and other component references for useful patterns, but do not transplant a generic kit or add a dependency without asking.

## Approaches considered

1. **Campus Wayfinding — selected.** One visual system for all pages: campus-route structure, stop markers, route bands, trip/time hierarchy, and change states. Public pages prioritize finding a route and fare; staff pages prioritize dispatch and booking decisions. This is most specific to the product while still supporting both modes.
2. **Editorial Campus Journal.** A paper-led campus publication style could make public information expressive, but risks making high-frequency operations and data-heavy staff screens slower to scan.
3. **Uniform dashboard kit.** A repeated sidebar, equal metric cards, and standard charts would be fastest, but would violate the request for a distinctive design and fail to express the transport network.

The user selected approach 1 and then chose the Campus Wayfinding sketch over the Trip Docket, Route Network, Departure Board, and standard dashboard alternatives.

## Direction contract

- **THESIS:** KeCaS connects public campus travel information with the staff actions that put vehicles on routes; it refuses a generic admin-dashboard arrangement by making route relationships and stop identity legible in the work itself.
- **OWN-WORLD:** Campus wayfinding signs and route bands expressed in forest green, sand beige, and electric purple. Stop codes, route lines, and transfer/branch markers are the visual vocabulary; no Adire motifs, decorative pattern fills, color gradients, or glow effects.
- **STORY:** Staff first see the trips and booking requests needing attention, locate them in a campus corridor, and take an allowed dispatch or booking action. Passengers first understand where a route goes, what it costs, and how to request a seat.
- **FIRST VIEWPORT:** Staff overview uses a stable operations navigation rail, a clear “Dispatch overview” heading and schedule action, a large labeled route activity diagram, a booking-review queue beside it, and compact fleet/shift summaries below. Preserve this hierarchy on desktop; on narrow screens, prioritize booking/trip actions and keep route context readable instead of shrinking the map.
- **FORM:** Campus Wayfinding; the user-selected assigned direction, seed: `seed:9736d35045afb7bc`. The operation screen uses familiar navigation, tables, filters, and buttons; the route diagram is a signature visualization, not a replacement for controls. Extend the system across the public route board, passenger booking, sign-in, and all staff pages with page-appropriate density.
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Scope and constraints

- Redesign the existing frontend routes, shared public/staff shells, navigation, and reusable UI components. Preserve the existing routes, content meaning, API calls, session/permission behavior, feature flags, booking rules, and error states.
- Do not change backend contracts or invent new product capabilities, customer proof, operational metrics, or production data. Any illustrative data in visual comps must be clearly identified as illustrative.
- Match staff navigation visibility to the existing permission codes where necessary so the redesigned navigation exposes the pages already authorized to a role; do not change server-side authorization.
- Keep the implementation in the existing Next.js/React/CSS approach. Do not add packages or NuGet dependencies without approval.
- Include responsive layouts, keyboard-visible focus, reduced-motion behavior, readable contrast, and clear loading, empty, error, success, and permission-denied states.
- Treat “professional, unique, outstanding, not conventionally AI-generated” as an anti-goal for repetitive equal cards, glow/gradient decoration, generic icon tiles, and fabricated dashboard metrics.

## 21st.dev and design-source review

21st.dev metadata search surfaced route-network/departure-board patterns, responsive data tables, and ride-booking forms. These are references for route relationships, scanable rows, and passenger input flow only. No component code has been adopted, no package has been added, and the product-specific design should be authored in the existing stack.

## Acceptance checks

- Every listed route is visually redesigned and keeps its current working actions and API-backed data.
- Public/passenger and staff experiences share the approved world without using one page layout indiscriminately.
- Dispatch and booking review are visibly the staff priority; routes, stops, trips, and their states are understandable without relying on color alone.
- Role-based navigation reflects existing permissions; server-side permission checks remain authoritative.
- Layouts are checked at desktop, tablet, and phone widths, including table/map behavior and touch targets.
- Automated build/lint checks and browser inspection are run before completion; remaining issues are reported rather than hidden.

## Not in scope

Backend redesign, endpoint or database changes, feature changes, payment processing, adding new product pages, new dependencies, and replacing real transport data with fictional claims.
