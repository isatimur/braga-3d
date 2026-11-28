// Random walker names (docs/specs/social-v1.md 6f): "<animal> <colour> <nn>",
// pt-PT words for every language. Colours that do not change with gender.
// 12 x 5 x 90 = 5,400 names.

export const ANIMALS = ['Andorinha', 'Gaivota', 'Coruja', 'Raposa', 'Lince', 'Golfinho', 'Melro', 'Pardal', 'Esquilo', 'Ouriço', 'Cegonha', 'Lontra'];
export const COLOURS = ['Azul', 'Verde', 'Laranja', 'Lilás', 'Turquesa'];

const nameAt = (a, c, n) => `${ANIMALS[a]} ${COLOURS[c]} ${10 + n}`;

// random: (n) => Uint8Array of n random bytes. taken: Set of names in use.
export function pickName(random, taken) {
  for (let i = 0; i < 64; i++) {
    const [a, c, n] = random(3);
    const name = nameAt(a % ANIMALS.length, c % COLOURS.length, n % 90);
    if (!taken.has(name)) return name;
  }
  // a nearly full room: the first free name in order
  for (let a = 0; a < ANIMALS.length; a++) {
    for (let c = 0; c < COLOURS.length; c++) {
      for (let n = 0; n < 90; n++) {
        const name = nameAt(a, c, n);
        if (!taken.has(name)) return name;
      }
    }
  }
  return nameAt(0, 0, 0);
}
