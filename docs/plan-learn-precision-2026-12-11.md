# Language practice: ways to make it more precise

Status: idea list, 2026-12-11. Builds on Learning v1 (`docs/specs/learn-v1.md`,
`src/learn.js`, `src/learn-core.js`, `data/learn.json`, `npm run check:pt`).

## Where it stands

- **The content is small.** There is one mission (a galão for Tiago), one errand at the pastelaria, 22 glossary words and 13 phrases. All the text is pt-PT AO90, with en and ru translations.
- **The review is self-graded.** The learner presses "I knew it" or "I did not know", and fixed Leitner intervals (1, 3, 7, 14, 30 days) schedule the next review.
- **Speech plays only with an exact pt-PT voice.** If the device has none, the speak buttons are hidden.
- **The grammar gate runs only by hand.** `check:pt` sends every line to a local LanguageTool server. It is not part of `npm run verify` or CI, because it needs Java or Docker.
- **No line is reviewed yet.** Every line has `reviewed: false`, so the learn mode is off on the public site. It shows only on localhost or with `&unreviewed=1`, and always with a "not reviewed" mark.

So precision has two halves:
1. **Is what we teach right?** This covers spelling, grammar, the pt-PT variant, register and regional usage.
2. **Do we judge the learner right?** This covers what they type, say and hear, and when they see each card again.

## A. Is what we teach right?

1. **A review packet for a native speaker. This unblocks the public site.**
   - A script exports every line as one page (or a CSV).
   - Each row shows:
     - the pt line;
     - who says it, where and when;
     - the en and ru translations;
     - the notes;
     - the audio, if any.
   - The reviewer ticks each line, or corrects it with a reason.
   - A second script writes `reviewed: true`, plus the reviewer and the date, back into `data/learn.json`, line by line.
   - Possible reviewers:
     - a paid pt-PT tutor (for example on italki);
     - a teacher from the Universidade do Minho's Portuguese courses for foreigners;
     - someone you know in Braga.
   - This is the only item that needs a person. It is also the one the public launch waits on.
2. **Automatic gates in CI, before the human reads anything.**
   - LanguageTool can run as a Docker service in GitHub Actions. Then `check:pt` becomes a real gate instead of a manual step.
   - A spelling check against a pt-PT AO90 word list: the LibreOffice/Hunspell pt_PT dictionary, which runs locally.
   - A pt-BR marker list, a tiny local rule set:
     - "estar + gerúndio" (as in "estou tocando");
     - "ônibus", "trem", "café da manhã";
     - "você" used where pt-PT would drop the pronoun.
   - A register check. Each speaker keeps one form of address: tu, você or o senhor/a senhora. Each line gets a `register` field, and the check rejects a line that breaks it.
3. **Sources for usage claims.**
   - Example: "cimbalino in the North, bica in Lisbon."
   - Each note that states a usage fact carries a URL: Ciberdúvidas da Língua Portuguesa, Priberam or Infopédia.
   - This is the same rule the 3D maps follow for heights.
4. **A back-translation check of en and ru.**
   - A second model translates the pt line back, and a script compares the result with our en and ru text.
   - A mismatch is flagged for review, never fixed automatically.

## B. Do we judge the learner right?

5. **Production cards, not just "I knew it".**
   - The learner types the Portuguese, and the app compares it word by word.
   - The feedback should be exact:
     - "galao": the right word, but the til is missing (galão);
     - "o galão": wrong article, because galão is masculine but this card wants "um";
     - word order shown as a two-line diff.
   - Each card has a list of accepted answers. For example, "Queria um galão, por favor." and "Queria um galão, se faz favor." are both right. Without the list, the app marks correct answers wrong.
6. **Speaking.**
   - Web Speech recognition with `lang: 'pt-PT'` turns what the learner says into text.
   - The app compares that text with the same accepted-answers list and shows a word-level diff.
   - Be honest in the interface: recognition measures whether the learner was understood, not their accent. Show "understood" or "not understood", with the words it heard, never an accent score.
   - Fallback: where recognition is missing (Firefox, some phones), the card becomes a typing card.
7. **Dictation.**
   - The app plays a line, and the learner types it.
   - It is marked with the same word-level diff.
   - This trains the ear for the closed vowels of pt-PT, which learners hear least.
8. **A better schedule.**
   - Replace the fixed intervals with FSRS, an open algorithm that schedules from each answer's history.
   - Keep a separate record per skill for each phrase:
     - recognise (pt to meaning);
     - produce (meaning to pt);
     - listen;
     - speak.
   - Knowing "galão" when you read it does not mean you can say it.

## C. Right for the place and the moment

9. **Every errand happens at a real place on the map.**
   - Each errand is a 3-4 line exchange.
   - Planned places:
     - the pharmacy (farmácia): asking for something for a cold;
     - the tourist office (posto de turismo): asking the way to the Sé;
     - a tasca: ordering a fino, the northern word for a small draught beer;
     - the market: asking for fruit by weight;
     - a bus stop: asking which bus goes up to Bom Jesus.
   - The OSM tags of real shops place them: `shop=bakery` for the pastelaria, `amenity=pharmacy` for the farmácia.
10. **The calendar decides which phrases come up.**
    - Greetings already follow the Lisbon hour.
    - Add the day and the calendar:
      - "Bom fim de semana" on a Friday;
      - "Bom São João!" around 23-24 June (`data/festas.json` and `calendar.json` already exist);
      - "Boas Festas" during Braga é Natal.
11. **Real signs as vocabulary.** The words come from the street names and signs a visitor sees on the map: Rua, Largo, Praça, Saída, Farmácia, Fechado. The glossary already does part of this.
12. **Northern usage, marked as northern.**
    - Words: fino, cimbalino, sapatilhas, and others.
    - Each gets a "Norte" label and a source. A learner then knows that Lisbon says it differently.

## D. Audio that is always pt-PT

13. **Recorded audio instead of browser voices.**
    - Many devices have no pt-PT voice, so today the speak buttons disappear there.
    - Generate one clip per line with a licensed neural pt-PT voice, from Azure or ElevenLabs, under a licence that allows use in the app.
    - Ship the clips as files.
    - The native reviewer also listens to them. Generated audio can stress the wrong syllable.
14. **Stress and sound hints for hard words.**
    - Example: galão is [ɡɐˈlɐ̃w], with the stress on the last syllable.
    - The hints come from a dictionary with a source, not from memory.

## E. Practise with people

15. **Language-exchange corners in the multiplayer world.**
    - Proximity chat and voice exist: `src/social-voice.js`.
    - A marked spot, such as a café terrace, becomes a place where learners meet pt-PT speakers who opt in.
    - It needs moderation and a report button before it opens.

## F. Measure precision

- **Content:** the share of lines reviewed, LanguageTool hits (target 0), spelling-list misses (target 0) and pt-BR markers found (target 0).
- **Learners:** error rates per card, counted on the device only, with no server. A card that most people get wrong usually has a content problem: an answer missing from the accepted list, or a misleading prompt. Fix the content first.

## Order I recommend

1. A1: the review packet and a named reviewer. The public launch waits on this.
2. A2: the LanguageTool, spelling and pt-BR gates in CI. They are cheap, and they keep the reviewer's time for real questions.
3. B5 with the accepted-answer lists, then B6 speaking and B7 dictation. These turn passive review into practice.
4. D13: recorded pt-PT audio, so practice works on every device.
5. B8: FSRS with a separate record per skill.
6. C9 and C10: more errands at real places, tied to the calendar.
7. E15: exchange corners, after moderation exists.
