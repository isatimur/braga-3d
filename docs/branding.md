# Branding (white label)

Each city sets its look in the `brand` block of `cities/<id>.json`. `src/brand.js` reads it at boot (`applyCityShell()`), sets CSS custom properties on `<html>`, and `style.css` does the rest. A city without a `brand` block keeps the Braga defaults written in `:root`.

```json
"brand": {
  "name": { "pt": "Braga", "en": "Braga", "ru": "Брага" },
  "colors": {
    "primary": "#e3001b", "primary_press": "#b80016", "on_primary": "#ffffff",
    "accent": "#7a1830", "deep": "#521424", "highlight": "#e0a948", "paper": "#ffffff", "mist": "#f2efea"
  },
  "logo": { "type": "builtin", "mark": "B" },
  "domain": "https://braga-3d.com",
  "links": [{ "label": { "pt": "...", "en": "...", "ru": "..." }, "href": "https://..." }]
}
```

| Key | Sets | Required |
|---|---|---|
| `name {pt,en,ru}` | header name, loader title, `og:site_name` (the city name still drives the share texts) | yes |
| `colors.primary` | `--brand-primary`: filled controls, selected states, the tile frame, loader | yes |
| `colors.primary_press` | `--brand-primary-press`: hover and pressed fills | yes |
| `colors.on_primary` | `--brand-on-primary`: text on primary fills | yes |
| `colors.accent` | `--brand-accent`: quiet text accents on white | yes |
| `colors.deep` | `--brand-deep-rgb`: the dark tint behind the side panel, chips and compass. White text sits on it, so give a dark colour. | no |
| `colors.highlight` | `--brand-highlight`: gold accent of the dark desktop UI | no |
| `colors.paper`, `colors.mist` | `--brand-paper`, `--brand-mist`: card white and the pale panel | no |
| `logo` | `{type:"builtin", mark}`: one or two letters on the tile; `{type:"image", src}`: your file, path or https URL | yes |
| `domain` | canonical host of the brand | no |
| `links[]` | extra credit links, added to the footer credits | no |

Checks (`npm run verify`, step `brand`, runs `node scripts/check-brand.mjs --all`): all required keys and every colour `#rrggbb`. `on_primary` on `primary` and on `primary_press` needs 4.5:1 or more (WCAG 2.x). White text on `accent` and on `deep` needs the same. `logo.src` must start with `/` (not `//`) or `https://`, and must not hold quotes, brackets, spaces or backslashes. Run one city with `--city <id>` or one file with `--file <path>`. Cities without a `brand` block are skipped. The pure validator is `validateBrand()` in `src/brand.js`, tested in `scripts/check-brand.test.mjs`.

Rules:

- Brand colours cover the 2D interface only. Real-world colours in the 3D scene (buildings, flags, road paint) are data, not brand.
- Never use the municipality's logo or typeface (PRODUCT.md). Supply your own logo file.
- Set `deep` and `highlight` together with `primary`. Without them, the Braga maroon and gold fill in.
- Not yet covered: the static `theme-color` and meta tags in `index.html`. The app rewrites them at boot, but crawlers see the Braga shell.
- Not yet covered: the walk and game HUD highlight tints (`#ea7685`, `#f2394f`, `#d84f61`).
- Not yet covered: the star icon data URI in `phone-v2.css`.
- Not yet covered: the hard-coded `rgba(216, 79, 97, ...)` and `rgba(22, 6, 10, ...)` tints. They sit in `src/style.css` (lines 1775, 1777, 1820, 1882, 1955, 1973, 2006, 2082) and `src/hud.css` (line 551). This includes the `.game-act.is-on` gradient. A teal brand still shows red-pink there.

Preview: in dev only, `?brand=demo` loads a teal test brand from `src/brand-demo.js`. The import sits behind `import.meta.env.DEV`, so production builds drop it.
