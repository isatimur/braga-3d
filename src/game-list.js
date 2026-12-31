const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" /></svg>`;
const small = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" /></svg>`;

export const PARK_GAMES = ['climb', 'crux', 'workout', 'skate', 'penalty'];
export const CITY_GAMES = ['castanhas', 'aneis', 'neighbours', 'azulejo', 'history'];
export const FESTIVE_GAME = 'passas';
export const GAMES_SVG = svg('M7.5 7h9a5 5 0 0 1 4.9 4l1 4.6a2.6 2.6 0 0 1-4.6 2.1L15.6 15H8.4l-2.2 2.7a2.6 2.6 0 0 1-4.6-2.1l1-4.6a5 5 0 0 1 4.9-4zM8 9.4v3.4M6.3 11.1h3.4M15.4 12.2h.01M17.6 10h.01');
export const GAME_ICONS = {
  climb: svg('M9 21 7 9l3-6h5l2 5-1 13M11 8h.01M14 11h.01M10.5 14h.01M14 17h.01'),
  crux: svg('M4 20 10 9l3 4 3-6 5 13zM10 9V3l5 2-5 2'),
  workout: svg('M4 21V4M20 21V4M4 5h16M9.5 5v4M14.5 5v4M9.5 9l1 3v5M14.5 9l-1 3v5M12 8.2a1.3 1.3 0 1 0 .01 0M10.5 12h3'),
  skate: svg('M3 9c1.5 2 2.5 2.5 4.5 2.5h9c2 0 3-.5 4.5-2.5M8 15.5a1.5 1.5 0 1 0 .01 0M16 15.5a1.5 1.5 0 1 0 .01 0M8 11.5v3M16 11.5v3'),
  tree: svg('M12 2.5 7.5 9h2L6 14h2.5L5 18.5h14L15.5 14H18l-3.5-5h2zM12 18.5v3'),
  carousel: svg('M3 9c2-3.5 5.5-5 9-6 3.5 1 7 2.5 9 6zM12 9v12M6.5 9v8M17.5 9v8M4 21h16M5 14.5h3M16 13h3'),
  wheel: svg('M12 3.5a8 8 0 1 0 .01 0M12 3.5v16M4 11.5h16M6.3 5.8l11.4 11.4M17.7 5.8 6.3 17.2M12 11.5 8 21.5M12 11.5l4 10'),
  penalty: svg('M12 3a9 9 0 1 0 .01 0M12 8.2l3.6 2.6-1.4 4.2H9.8l-1.4-4.2zM12 8.2V3.2M15.6 10.8l4.9-1.5M14.2 15l3 4.2M9.8 15l-3 4.2M8.4 10.8 3.5 9.3'),
  passas: svg('M12 3a9 9 0 1 0 .01 0M12 7v5l3 2M12 3v1.5M21 12h-1.5M12 21v-1.5M3 12h1.5'),
  azulejo: small('M2.5 3.5h11v9h-11zM5.2 6.3h1.4M5.2 9.4h3.6M11.6 5.4v3.4'),
  neighbours: small('M5.5 3a2.2 2.2 0 1 0 .01 0M1.8 13c.2-2.8 1.5-4.2 3.7-4.2S9 10.2 9.2 13M8.8 2.5h5.4v3.8h-2.7L9.8 7.8V6.3h-1'),
  aneis: small('M4.5 3.5a2.3 4.5 0 1 0 .01 0M11.5 3.5a2.3 4.5 0 1 0 .01 0M1 8h1.5M7 8h2.5M14 8h1'),
  castanhas: small('M8 2.2c1.3 2 5.3 3.2 5.3 6.6A5.2 4.8 0 0 1 8 13.6a5.2 4.8 0 0 1-5.3-4.8C2.7 5.4 6.7 4.2 8 2.2zM3.1 10.3c2.9 1.3 6.9 1.3 9.8 0'),
  history: small('M8 1.8l1.6 3.5 3.8.4-2.8 2.6.8 3.8L8 10.2 4.6 12.1l.8-3.8-2.8-2.6 3.8-.4z'),
};

export function describeGames(doc, { azulejo, history }) {
  const { games, boards, ui, midnight } = doc;
  const park = Object.fromEntries(Object.entries(games).map(([id, { name, about }]) => [id, { name, about }]));
  return {
    ...park,
    castanhas: { name: boards.names.castanhas, about: ui.chestnuts },
    aneis: { name: boards.names.aneis, about: ui.rings },
    neighbours: { name: ui.neighbours, about: ui.greet },
    passas: { name: boards.names.passas, about: midnight.about },
    azulejo: { name: azulejo, about: ui.shards },
    history: { name: history, about: ui.history },
  };
}
