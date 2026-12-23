export const PLAY3_PARTS = ['dress', 'mochila', 'words', 'pets', 'sorte'];

export function playFlags(city, params, onPlayPage) {
  const braga = city.id === 'braga';
  const asked = params.get('play3');
  const wanted = asked === '1' ? PLAY3_PARTS : asked ? asked.split(',') : Array.isArray(city.play3_default) ? city.play3_default : [];
  const unknown = asked && asked !== '0' && asked !== '1' ? wanted.filter((part) => !PLAY3_PARTS.includes(part)) : [];
  const parts = new Set(!braga || asked === '0' ? [] : wanted.filter((part) => PLAY3_PARTS.includes(part)));
  if (parts.has('pets') || parts.has('sorte')) parts.add('dress');
  const more = [...parts].some((part) => part !== 'dress');
  const askedMore = more && !!asked;
  const hud = params.get('hud') === '2' || askedMore || (city.hud_default === true && params.get('hud') !== '1');
  const on = (flag, cityDefault) => params.get(flag) === '1' || askedMore || (hud && (more || cityDefault) && params.get(flag) !== '0');
  const festas = braga && hud && on('festas', city.festas_default === true);
  return { parts, unknown, hud, learn: braga && onPlayPage && on('learn', false), festas, mochila: festas && parts.has('mochila'), rodovia: braga && (params.get('rodovia') === '1' || (city.rodovia_default === true && params.get('rodovia') !== '0')) };
}
