# Product

<!-- impeccable:product-schema 1 -->

Inferred from the repository and the owner's requests in chat (2026-12-03); the owner said "go on" instead of an interview. Lines marked *(inferred)* are not confirmed.

## Platform

web

The same code ships as braga-3d.com and as an iOS app (Capacitor shell around the phone build, `app/`). Mobile web and the wrapped app stay `web`.

## Users

- Visitors and tourists in Braga on a phone, often one hand, often patchy 4G or offline. *(inferred from the offline-pack and network-adaptation work the owner asked for)*
- People who study Portuguese and want words, traditions and Braga's events in context (owner's program: "learn Portuguese and traditions").
- People who know Braga and enjoy seeing it in 3D, at home on a desktop. *(inferred)*

## Product Purpose

A true 3D model of Braga you can fly over, walk through and play in: places with history and photos, routes, the city's festivals (Natal, São João, Semana Santa), a street game that teaches Portuguese words and traditions, and an offline mode for the visit itself. Success: a visitor opens it in Braga, finds a place, walks there in 3D, learns a few words, and it works without a signal.

## Positioning

Built from open data (OpenStreetMap buildings first, Copernicus DEM, DGT orthophotos) and hand-checked against the real city, including the owner's own photos of the Christmas square. A generic map app has no walkable street-level Braga with its own traditions.

## Operating Context

- Map mode (orbit, places, routes, bottom sheet), walk mode (third-person hero, joystick), play mode (`/play`: missions, words, festas, pets, Natal dressing), cinema mode, offline pack panel.
- Languages: Portuguese (pt-PT), English, Russian and more; text must be grammatically correct.
- Five-city engine (Braga plus forks); Braga is the reference city.

## Capabilities and Constraints

- Phone build must hold the draw-call budget (`perf/budgets.json`, phone ≤ 191 calls at the /play start) and the HUD gates (`scripts/check-hud.mjs`).
- Feature flags: `hud_default`, `play3_default` per city (HUD One is on by default for Braga since the phone-app-v2 red build; `?hud=1` keeps the old HUD. Play v3, with the backpack, the Caderneta and the phrase book, is on by default for Braga since 2026-12-22; `?play3=0` turns it off). `rodovia_default` puts Parque da Rodovia and its games in the city (Braga since 2026-12-23; `?rodovia=0` takes them away). `show_unreviewed` shows texts that no native speaker has checked, always with a mark.
- Signing and App Store need the owner's Apple Developer account (not available yet).

## Brand Commitments

- The red-and-white tile "B" mark and the scalloped frame on place cards (Braga red #E3001B and white, from 2026-12-03; the earlier blue azulejo palette is retired). The city's bell logo and its typeface are never used.
- No brands or logos of third parties in the 3D scene.
- The owner's reference photos never ship.

## Evidence on Hand

Place photos with credits (`assets/img`, CC licences), landmark texts, routes, festas calendar, learn words (`data/learn.json`). No testimonials or usage numbers exist; do not invent them.

## Product Principles

1. The city is the interface: chrome gives way to the 3D view.
2. One thumb, one panel: on a phone, the main actions sit in thumb reach and only one panel is open at a time.
3. Works in Braga: offline and slow networks are first-class, not settings.
4. Every screen teaches a little Portuguese or a tradition, in correct language.
5. True to the real city, checked against open data and photos.

## Accessibility & Inclusion

Tap targets 44 × 44 px on phones, sheet text 14 px or more (check-hud), safe areas on iOS, reduced motion respected, screen-reader labels on icon buttons. *(the 44 px and 14 px floors are in the existing gates)*
