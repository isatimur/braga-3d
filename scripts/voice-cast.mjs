export const CAST = {
  'local-musica': { voice: 'IOntNi3WhlrGbqLWGi61', name: 'Beatriz', mood: 'cheerful, friendly' },
  'local-avo': { voice: 'A26KfvFuSKaMzhhYkSlQ', name: 'Adilson', mood: 'old man, gentle, slow' },
  'local-castanhas': { voice: '3m3PR1ZiX4lfQlaD0mrf', name: 'Rui', mood: 'friendly street vendor' },
  'local-estudante': { voice: 'Fij0Q07RV232HQv4oaiV', name: 'Lourenço', mood: 'eager, playful' },
  'local-vizinha': { voice: 'nJ5NFqyKb8kn9JBPmo6i', name: 'Joana', mood: 'gossipy, amused' },
  'local-bola': { voice: null, name: 'Dinis (designed)', mood: 'cheeky, lively' },
  'mission-pasteleira': { voice: 'bBNhdwrIjl4fcVYiRbT2', name: 'Marta', mood: 'cheerful, welcoming' },
  'mission-pescador': { voice: 'ejarTsrf33xoVlH9hMuy', name: 'Luis', mood: 'warm, unhurried' },
  'mission-estudante': { voice: '3vHrBmgHDatdVziPG67r', name: 'Bia Melo', mood: 'proud, playful' },
  'mission-taxista': { voice: 'aLFUti4k8YKvtQGXv0UO', name: 'Paulo', mood: 'proud, relaxed' },
  'mission-musico': { voice: 'WiZaLVoDD2yE0Fxcw2Vv', name: 'Tiago', mood: 'dreamy, warm' },
  'mission-fadista': { voice: '2mo25xfFwekt7NXl441d', name: 'Leonor', mood: 'inviting, warm' },
  'mission-futebolista': { voice: 'RROBrqjHiRb8zmRgGV11', name: 'Dinis', mood: 'energetic, slightly out of breath' },
  'mission-avo-minhota': { voice: null, name: 'Avó Conceição (designed)', mood: 'tender, slow' },
};

export const MOODS = {
  'Chega aqui, falta-me alguém nas palmas!': 'calling out, cheerful',
  'Vem devagar, que os pombos estão a almoçar!': 'old man, calling softly',
  'Quentes e boas!': 'street vendor calling out',
  'Eu não sou coscuvilheira. Só varro muito devagar.': 'mock innocent, gossipy',
  'O Fausto põe sempre uma castanha a mais. Mas eu não disse nada!': 'whispering a secret, amused',
  'Aposto que não dás cinco toques!': 'daring, cheeky',
  'Ensina-me isso!': 'amazed, excited',
  'A bola fugiu! Outra vez!': 'laughing, encouraging',
  'Falta-me a letra e falta-me o nome. Ajudas-me? Cada vizinho sabe um bocadinho.': 'hopeful, asking a favour',
  'O Fausto canta quando julga que ninguém ouve. Mas eu não disse nada!': 'whispering a secret, amused',
  'O ritmo é fácil! Faz como a bola: pum, pum, pá!': 'excited, playful rhythm',
  'Outra! Outra!': 'shouting for more, excited',
  'Bravo! Até os pombos ficaram.': 'old man, touched, happy',
  'Leva estes cinco cartuchos aos vizinhos. Depressa, que arrefecem!': 'street vendor, urgent, excited',
  'Ai, que quentinhas! Os pombos vão ficar com inveja.': 'old man, delighted, warm laugh',
  'Que bem cheira! A próxima canção é para ti.': 'delighted, thankful',
  'Salvaste-me o exame! Com fome ninguém estuda.': 'relieved, laughing',
  'Já sabia que vinhas. Eu sei tudo nesta rua!': 'smug, amused',
  'Bué rápido! Assim ganhas qualquer corrida!': 'amazed, excited',
  'Castanhas para a banda toda!': 'street vendor calling out, happy',
  'Certo! Vais ser tu a fazer o exame por mim.': 'delighted, laughing',
  'Não acredito! Pago eu o próximo café.': 'astonished, laughing',
  'Calma! Aqui pede-se por favor.': 'firm but kind',
  'Desculpe? Pode repetir?': 'puzzled, polite',
  'Ai, que rapaz tão rápido! Toma, um beijinho.': 'delighted, tender',
  'Ah, que bem que sabe! Obrigado, fico a dever-te uma.': 'relieved, grateful',
};

const READ_AS = {
  'Estaladiça! Ainda há 1.': 'Estaladiça! Ainda há uma.',
  'Estaladiça! Ainda há 2.': 'Estaladiça! Ainda há duas.',
};
const NUMBERS = {
  0: 'zero', 1: 'um', 2: 'dois', 3: 'três', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito',
  1089: 'mil e oitenta e nove', 1772: 'mil setecentos e setenta e dois', 1905: 'mil novecentos e cinco', 1915: 'mil novecentos e quinze', 1924: 'mil novecentos e vinte e quatro',
};

export function readAs(text) {
  const words = (READ_AS[text] ?? text)
    .replace(/\d+/g, (digits) => {
      if (!NUMBERS[digits]) throw new Error(`no words for ${digits} in "${text}"`);
      return NUMBERS[digits];
    })
    .replaceAll('Sr. ', 'senhor ');
  return words[0].toLocaleUpperCase('pt') + words.slice(1);
}
