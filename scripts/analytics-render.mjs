// Renders a buildReport() result as one static, accessible HTML page.
// Tables carry every number; the inline SVG bars only repeat them.
// No script, no external file, no cookie.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = (x) => (x == null ? 'n/a' : `${(x * 100).toFixed(1).replace(/\.0$/, '')} %`);

function bar(count, max, label) {
  const w = max ? Math.round((count / max) * 100) : 0;
  return `<svg class="bar" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><rect width="100" height="10" class="bg"/><rect width="${w}" height="10" class="fg"/></svg>`;
}

function table(caption, head, items, { name = (r) => r.name, empty = 'No data / Sem dados' } = {}) {
  const max = Math.max(0, ...items.map((r) => r.count));
  const body = items.length
    ? items.map((r) => `<tr><th scope="row">${esc(name(r))}</th><td class="n">${r.count}</td><td>${bar(r.count, max, `${name(r)}: ${r.count}`)}</td></tr>`).join('')
    : `<tr><td colspan="3">${esc(empty)}</td></tr>`;
  return `<table><caption>${esc(caption)}</caption><thead><tr><th scope="col">${esc(head)}</th><th scope="col" class="n">N</th><th scope="col"><span class="sr">Bar / Barra</span></th></tr></thead><tbody>${body}</tbody></table>`;
}

const CSS = `:root{color-scheme:light;--ink:#1d1a1a;--paper:#fff;--mist:#f2efea;--brand:#b80016}
*{box-sizing:border-box}body{margin:0;font:16px/1.55 system-ui,sans-serif;color:var(--ink);background:var(--paper)}
main{max-width:52rem;margin:0 auto;padding:1.5rem 1rem 4rem}h1{font-size:1.7rem;margin:.2rem 0}h2{font-size:1.25rem;margin-top:2.2rem;border-top:2px solid var(--mist);padding-top:1rem}
.banner{background:#fff3cd;border:2px solid #8a6d00;padding:.75rem 1rem;font-weight:700}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.75rem;padding:0;list-style:none}
.cards li{background:var(--mist);padding:.75rem;border-radius:.5rem}.cards b{display:block;font-size:1.6rem}
table{width:100%;border-collapse:collapse;margin:1rem 0}caption{text-align:left;font-weight:700;padding:.3rem 0}
th,td{padding:.35rem .5rem;border-bottom:1px solid #ddd;text-align:left;vertical-align:middle}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;width:4rem}
.bar{width:100%;min-width:6rem;height:.8rem;display:block}.bg{fill:var(--mist)}.fg{fill:var(--brand)}
.sr{position:absolute;left:-9999px}.note{color:#555;font-size:.95rem}.cols{display:grid;gap:1.5rem}
@media(min-width:44rem){.cols{grid-template-columns:1fr 1fr}}
a{color:var(--brand)}:focus-visible{outline:3px solid #1d1a1a;outline-offset:2px}`;

export function renderReport(r, { cityName = r.city, sample = false } = {}) {
  const d = r.dispersal;
  const title = `${cityName} ${r.month} - ${sample ? 'SAMPLE DATA - ' : ''}usage report / relatório de utilização`;
  const rule = d.rule === 'list'
    ? { pt: 'uma lista fixa de lugares muito conhecidos', en: 'a fixed list of well-known places' }
    : { pt: `os ${d.headlineN} lugares mais abertos do mês`, en: `the ${d.headlineN} most opened places of the month` };
  const banner = sample
    ? `<p class="banner" role="note">SAMPLE DATA. These numbers are invented to show the layout. They are not real visits. / DADOS DE EXEMPLO. Estes números são inventados para mostrar o formato. Não são visitas reais.</p>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
${sample ? '<meta name="robots" content="noindex">' : ''}
<style>${CSS}</style>
</head>
<body>
<main>
<h1>${esc(cityName)} - ${esc(r.month)}</h1>
<p>Usage report for the interactive 3D map. / Relatório de utilização do mapa 3D interativo.</p>
${banner}
<h2 id="summary">Summary / Resumo</h2>
<ul class="cards" aria-labelledby="summary">
<li><b>${r.visits}</b>Visits / Visitas</li>
<li><b>${r.pageViews}</b>Page views / Vistas de página</li>
<li><b>${r.placeOpens}</b>Places opened / Lugares abertos</li>
<li><b>${r.routeStartsTotal}</b>Routes started / Percursos iniciados</li>
<li><b>${r.routeCompletions}</b>Routes finished / Percursos concluídos</li>
</ul>
<h2 id="places">Places / Lugares</h2>
${table('Places opened / Lugares abertos', 'Place / Lugar', r.places)}
<h2 id="routes">Routes / Percursos</h2>
${table('Routes started / Percursos iniciados', 'Route / Percurso', r.routeStarts)}
<div class="cols">
<section aria-labelledby="langs"><h2 id="langs">Languages / Idiomas</h2>
${table('Visits by language / Visitas por idioma', 'Language / Idioma', r.languages)}</section>
<section aria-labelledby="countries"><h2 id="countries">Countries / Países</h2>
${table('Visits by country / Visitas por país', 'Country / País', r.countries.rows, { name: (x) => (x.id === 'unknown' ? 'unknown / desconhecido' : x.id) })}</section>
</div>
<div class="cols">
<section aria-labelledby="platforms"><h2 id="platforms">Web and app / Web e app</h2>
${table('Visits by platform / Visitas por plataforma', 'Platform / Plataforma', r.platforms)}</section>
<section aria-labelledby="devices"><h2 id="devices">Devices / Dispositivos</h2>
${table('Visits by device / Visitas por dispositivo', 'Device / Dispositivo', r.devices)}</section>
</div>
<div class="cols">
<section aria-labelledby="referrers"><h2 id="referrers">Referrers / Origens</h2>
${table('Page views by referrer host / Vistas por origem', 'Host', r.referrers, { name: (x) => (x.id === '(direct)' ? 'direct / direto' : x.id) })}</section>
<section aria-labelledby="campaigns"><h2 id="campaigns">Campaigns / Campanhas</h2>
${table('Page views by utm source / medium / campaign', 'Campaign / Campanha', r.campaigns)}</section>
</div>
<h2 id="uniques">Unique visitors per day / Visitantes únicos por dia</h2>
<p class="note">Peak day / Dia de pico: ${r.uniqueVisitorsPeakDay}. Weekly and monthly unique visitors cannot be computed, by design: the visitor code changes every day. / Visitantes únicos semanais e mensais não podem ser calculados, por desenho: o código do visitante muda todos os dias.</p>
${table('Distinct daily visitor codes / Códigos diários distintos', 'Day (UTC) / Dia (UTC)', r.uniqueVisitorsPerDay.map((d) => ({ id: d.day, name: d.day, count: d.count })), { empty: 'No data / Sem dados' })}
<h2 id="dispersal">Dispersal / Dispersão</h2>
<p>Share of place opens that go to lesser-known places. / Parte das aberturas que vai para lugares menos conhecidos.</p>
<ul class="cards"><li><b>${pct(d.lesserShare)}</b>Lesser-known share / Parte menos conhecida</li>
<li><b>${d.lesserPlacesReached} / ${d.lesserPlacesTotal}</b>Lesser-known places reached / Lugares menos conhecidos alcançados</li></ul>
<p class="note">Well-known = ${esc(rule.en)}: ${d.wellKnown.map((p) => esc(p.name)).join(', ') || 'none'}. Every other place counts as lesser-known. / Muito conhecidos = ${esc(rule.pt)}. Os restantes são menos conhecidos.</p>
<ul class="cards"><li><b>${pct(d.perVisit.shareWithPlaceOpen)}</b>Visits that opened a place / Visitas que abriram um lugar</li>
<li><b>${pct(d.perVisit.shareWithLesserPlace)}</b>Of those, visits that reached a lesser-known place / Destas, visitas que chegaram a um lugar menos conhecido</li>
<li><b>${d.perVisit.avgPlacesPerVisit == null ? 'n/a' : d.perVisit.avgPlacesPerVisit.toFixed(1)}</b>Different places per such visit / Lugares diferentes por visita</li></ul>
${d.neverOpened.length ? `<p class="note">Never opened this month / Nunca abertos neste mês: ${d.neverOpened.map((p) => esc(p.name)).join(', ')}.</p>` : ''}
<h2 id="method">How we count / Como contamos</h2>
<div class="cols">
<section lang="en"><h3>English</h3>
<ul>
<li>A visit is one page load, with its own random code that lives in memory only. A reload is a new visit.</li>
<li>Robots are stored but left out of every number here (${r.botsExcluded} robot events this month).</li>
<li>A place open is one tap on a place card. A route start is one press on Start.</li>
<li>The language is the one the visitor chose in the map.</li>
<li>Months follow ${esc(r.timeZone)} time.</li>
</ul>
<h3>What we do not collect</h3>
<ul>
<li>No cookies. No account. No identifier on your device.</li>
<li>No name, email, IP address or exact position.</li>
<li>Country is the two-letter code the host knows at its edge. We never store the IP address.</li>
<li>We keep counts only. This page shows no single visitor.</li>
</ul></section>
<section lang="pt"><h3>Português</h3>
<ul>
<li>Uma visita é um carregamento da página, com um código aleatório que vive só na memória. Recarregar é uma nova visita.</li>
<li>Os robôs são guardados mas ficam fora de todos os números (${r.botsExcluded} eventos de robôs neste mês).</li>
<li>Abrir um lugar é um toque num cartão de lugar. Iniciar um percurso é um toque em Começar.</li>
<li>O idioma é o que o visitante escolheu no mapa.</li>
<li>Os meses seguem a hora de ${esc(r.timeZone)}.</li>
</ul>
<h3>O que não recolhemos</h3>
<ul>
<li>Sem cookies. Sem conta. Sem identificador no seu dispositivo.</li>
<li>Sem nome, email, endereço IP ou posição exata.</li>
<li>O país é o código de duas letras que o servidor conhece à entrada. Nunca guardamos o endereço IP.</li>
<li>Guardamos apenas contagens. Esta página não mostra nenhum visitante.</li>
</ul></section>
</div>
<p class="note">${r.eventsInMonth} events in the month, ${r.eventsIgnored} not used by this report. / ${r.eventsInMonth} eventos no mês, ${r.eventsIgnored} não usados neste relatório.</p>
</main>
</body>
</html>
`;
}
