// Test-only palette for ?brand=demo (dev server only; see src/brand.js).
// A teal brand with a different name and mark, to prove the 2D UI follows the brand block.
export const DEMO_BRAND = {
  name: { pt: 'Demo', en: 'Demo', ru: 'Демо' },
  colors: {
    primary: '#0b7a75',
    primary_press: '#085c58',
    on_primary: '#ffffff',
    accent: '#124e5f',
    deep: '#0d3b45',
    highlight: '#5fd1c8',
    paper: '#ffffff',
    mist: '#e8f1f0',
  },
  logo: { type: 'builtin', mark: 'D' },
  domain: 'https://demo.example.com',
  links: [{ label: { pt: 'Demo Turismo', en: 'Demo Tourism', ru: 'Demo Turismo' }, href: 'https://example.com/' }],
};
