# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Passengers** use the public site to find routes, fares, availability, and vehicle information; signed-in passengers can request seats, track their own booking records, cancel eligible requests, and send feedback.
- **Drivers** use a linked account to check in/out of their own shifts and act on trips assigned to them.
- **Operators** manage fleet and driver records, shifts, payment records, and reports.
- **Managers** coordinate the transport network, fares, trips, bookings, notices, payments, and reporting.
- **Administrators** have the operational capabilities plus user administration and audit access.

## Product Purpose

KeCaS is a campus transport management system for keke, cab, and shuttle services. It connects public transport information and passenger booking with staff operations for vehicles, drivers, shifts, routes, fares, trips, notices, payments, and feedback. The repository identifies this as a FUNAAB group project. No quantitative success target has been confirmed.

## Positioning

KeCaS brings the passenger-facing route and fare information together with the operational records and actions used to dispatch campus transport.

## Operating Context

Passengers use the public site before and around travel; staff use the operations app to manage dispatch and booking decisions. Drivers can perform self-service shift and assigned-trip actions. Payment records are ledger entries; the system does not move money.

## Capabilities and Constraints

- The existing product includes a Next.js web frontend and a versioned `/api/v1` backend.
- Server-side role permissions and ownership checks govern protected operations.
- Routes, stops, vehicles, drivers, shifts, scheduled trips, passenger bookings, fares, public notices, feedback, record-only payments, reports, and audit events are represented in the existing API.
- Booking, payment, feedback, and notice modules are controlled by feature flags and may be disabled in an environment.
- Keep existing product behavior and real data/API connections during the redesign. Do not invent testimonials, customers, performance figures, or unsupported capabilities.

## Brand Commitments

- Keep the product name **KeCaS**.
- The user explicitly requests replacing the current visual language and specifies forest green, sand beige, and electric purple for the redesign. Detailed visual-system decisions belong in the design direction, not product truth.

## Evidence on Hand

- Product/API overview: `README.md`.
- User roles and seeded permission sets: `Backend/src/kecas.infrastructure/Seeding/SeedRunner.cs`.
- API endpoints: `Backend/src/kecas.api/Endpoints/`.
- Public/passenger/staff frontend pages: `Frontend/src/app/`.
- No approved testimonials, customer logos, or quantitative outcome claims have been supplied.

## Product Principles

- Keep public route/fare information connected to the operational records behind it.
- Make dispatch and booking decisions clear and traceable.
- Show only the actions a role is authorized to take.
- Preserve the distinction between payment recording and actual money movement.
