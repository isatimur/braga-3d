# play-mobile-v3: sources read again (Phase 0)

Read on 2026-11-30 (Lisbon), one fetch per URL, for `docs/specs/play-mobile-v3.md` Rev. 2, "Sources". Status: **V** the page was read and the quote is on it; **P** read, but the page is not a source for a claim; **U** not read or not found. A row with U backs no prop.

The reader was a fetch tool that returns short quotes. A quote marked "(part)" is a part of a longer sentence on the page.

| id | URL | Status | `read_on` | Quotes found on the page |
|---|---|---|---|---|
| `natal-braga` | https://natal.braga.pt/ | V | 2026-11-30 | "De 1 de dezembro de 2026 a 10 de janeiro de 2027." · "O Mercado de Natal e a Casa do Pai Natal estão na Avenida Central de 1 de dezembro a 6 de janeiro." · "O Mercado de Natal e a Casa do Pai Natal ficam na Avenida Central, com o carrossel e a roda gigante; a árvore de Natal está na Praça da República e a pista de gelo no Campo da Vinha." · listing "Inauguração das Luzes", "Avenida Central · 1 dez. · 17h30", "Este dia é celebrado em festa por toda a cidade, mas tem como ponto principal a Avenida Central." · listing "Bolo-Rei Gigante", "Praça Municipal · 12 dez. · 17h" · listing "Parada de Natal", "Centro Histórico · 13 dez. · 16h" |
| `sj-luz` | https://saojoaobraga.pt/event/faca-se-luz-2026/ | V | 2026-11-30 | "Este momento assinala o início das Festas de São João de Braga através do acender das luzes das ornamentações" (part) · "17 de Junho, 2026", "22h00", "Avenida Central, 10, Braga" |
| `sj-n24` | https://saojoaobraga.pt/2026/06/24/milhares-viveram-a-maior-noite-do-ano-sao-joao-de-braga-fez-se-entre-tradicao-musica-e-alhos-porros/ | V | 2026-11-30 | "Por entre martelos, manjericos e alhos-porros, os bracarenses e visitantes percorreram as ruas da cidade" (part) · "os Grupos de Bombos, Grupos de Zés P'reiras, Gaiteiros, Gigantones, Cabeçudos e Grupos Folclóricos deram vida" (part) · "À uma da manhã, … Fogo de Artifício, lançado do Picoto" (two parts) |
| `sj-brochuras` | https://saojoaobraga.pt/wp-content/uploads/2026/07/Brochura_Sao_Joao_Braga_2025.pdf | V | 2026-11-30 | The PDF text (pdftotext): "CORTEJO HISTÓRICO", "CORTEJO SANJOANINO", "CORTEJO ETNOGRÁFICO", "CORTEJO DE ABERTURA", "CORTEJO DAS RUSGAS" · "01H00— MONTE PICOTO / FOGO DA PONTE" |
| `sj-brochura-2019`, `-2023`, `-2024` | not located | **U** | — | The spec gives no URL for these three brochures and this pass did not search for them. Their quotes ("marteladas e os alhos porros", the cascata sentence, "Gigantones e Cabeçudos" as a cortejo name) are not confirmed. Phase 8 must find and read them before any São João row uses them. |
| `sj-farturas` | https://saojoaobraga.pt/2026/06/22/churraria-yolanda-e-a-fartura-das-festas-de-sao-joao-de-braga-2026/ | V | 2026-11-30 | "Este ano, estiveram a concurso doze roulotes de farturas." |
| `sj-programa` | https://www.saojoaobraga.pt/programa/todo-o-programa/ | V | 2026-11-30 | "Espetáculo de Pirotecnia – Encerramento", "24 de Junho, 2026 - 23h30", "Avenida Central, 10, Braga". The page has no Monte Picoto entry. |
| `wiki-sao-joao` | https://pt.wikipedia.org/wiki/Festa_de_S%C3%A3o_Jo%C3%A3o_em_Braga | P | 2026-11-30 | The page carries the tag "Este artigo não cita fontes confiáveis." · "A cidade é extensamente decorada, desde as mais importantes ruas do centro histórico," (part) · "pelo caminho tocavam concertina e cavaquinhos" (part) |
| `ss-procissoes` | https://semanasantabraga.com/programa/procissoes/ | V | 2026-11-30 | "com grosseiras vestes de penitência, descalços e encapuçados, de cordas à cinta" · "uns empunhando matracas e outros alçando fogaréus (taças com pinhas a arder)" · "Quinta-feira Santa, 21h30, sai da igreja da Misericórdia" · "Sexta-feira Santa, 21h30, sai da Sé catedral" · "As matracas dos farricocos vão silenciosas." |
| `wiki-semana-santa` | https://pt.wikipedia.org/wiki/Semana_Santa_de_Braga | V | 2026-11-30 | "é artisticamente decorada por arcos de rua, pendões, painéis e outdoors" (part) · "Acompanham-no aquelas e outras irmandades, cavaleiros das Ordens Soberana de Malta e do Santo Sepulcro de Jerusalém" (part) · "Vão também os andores da Santa Cruz e da Senhora das Dores." |
| `visitbraga-monumentos` | https://visitbraga.travel/highlights/monumentos/ | V | 2026-12-01 | Re-read for Phase 4 (raw page, `highlight-excerpt` of each card, exact text): "A Igreja da Misericórdia integra um dos mais consideráveis legados do período renascentista na cidade."; "O interior é composto por uma nave única com abóbada de caixotões e uma capela-mor decorada com azulejos azuis e brancos do século XVIII." (Terceiros); "O novo templo resultou de um projeto do arquiteto lisboeta José Maia dos Santos." (São Lázaro); "Um achado raro e valioso no panorama arqueológico nacional." (Teatro Romano); "Os vestígios podem ser observados in situ, através de um pavimento em vidro instalado no interior do famoso estabelecimento bracarense "Frigideiras do Cantinho"." Earlier read (2026-11-30): the list of 26 names in the groups Mais Visitados, Medieval, Barroco, Contemporâneo. |
| `visitbraga-crivos` | https://visitbraga.travel/highlights/espacos-culturais/casa-dos-crivos/ | V | 2026-12-01 | "É exemplar único de uma tipologia habitacional com atributos arquitetónicos dos séculos XVII e XVIII." The page marks the house "Temporariamente encerrada". |
| `webraga-martelinhos` | https://webraga.pt/blog/o-sao-joao-as-suas-origens-pagas-e-os-martelinhos/ | P | 2026-11-30 | "cada martelada deve ser levada a bem, e vista como um desejo de boa fortuna…" A local blog; stays out of the data (D18). |

## What this changes for Phase 1 (the set `natal`)

Every claim of the five Natal sites has its quote on natal.braga.pt today:

| Site | Claim | Quote |
|---|---|---|
| `natal/republica` | the tree in the Praça da República | "a árvore de Natal está na Praça da República" |
| `natal/avenida` | the market, the Casa do Pai Natal, the carousel and the wheel on the Avenida Central; market and Casa until 6 January | "O Mercado de Natal e a Casa do Pai Natal estão na Avenida Central de 1 de dezembro a 6 de janeiro."; "… ficam na Avenida Central, com o carrossel e a roda gigante" |
| `natal/vinha` | the ice rink in the Campo da Vinha | "a pista de gelo no Campo da Vinha" |
| `natal/municipal` | the Bolo-Rei Gigante on 12 December in the Praça Municipal | listing "Bolo-Rei Gigante", "Praça Municipal · 12 dez. · 17h" |
| `natal/souto` | `claim: false` | see the two notes below |

Two notes for the owner (no prop left the plan):

1. **The carousel and the wheel have no end date on the page.** The 6 January date is given for the Mercado de Natal and the Casa do Pai Natal only. The spec puts every prop of `natal/avenida` under `{ from: start, to: 2027-01-06 }`. The build follows the spec: the carousel and the wheel leave with the market. That is a look rule for those two props, not a quote.
2. **`natal-braga` backs the festival and its dates only, not lit streets (Rev. 5.1, D29).** **The page does not name the Rua do Souto, and it has no sentence that says the streets are lit** (read again for Rev. 5.1: no sentence about the Rua do Souto, other lit streets or garlands). It has the listing "Inauguração das Luzes" (1 December, 17h30) with "celebrado em festa por toda a cidade". The garlands of `natal/souto` are `claim: false` and name `natal-braga` as `sources_for_streets`, as the spec says (D29). The owner checks the street at ship-look.

The hour 17h in the Bolo-Rei listing is new (the spec says "the source gives the day, not the hour"). The build keeps the spec rule: the cake shows all day on 12 December.

## What this changes for later phases

- `sj-programa` has no Monte Picoto entry. The Picoto fireworks rest on `sj-n24` and the 2025 brochure, as the spec says.
- The three older brochures are U (row above). The words "Gigantones e Cabeçudos" as a *cortejo name* and "marteladas" are not confirmed by the 2025 brochure text read here.
