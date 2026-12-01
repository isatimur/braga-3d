// Product events with no provider attached. emit() dispatches one
// CustomEvent on window and does nothing else: no network call, no storage,
// no identifier, no location. analytics.js attaches the provider, when the
// city config names one, by listening to this one event:
//
//   window.addEventListener('p3d:event', (e) => provider.track(e.detail.name, e.detail));
//
// e.detail, a frozen object with always these seven keys (null when unknown):
//   name     'city_opened'             the map is interactive (once per page load)
//            'landmark_selected'       a place card opens (stop = the place id)
//            'quest_started'           a route starts at its first stop (Start, Start again)
//            'quest_step_completed'    a stop's task solved
//            'quest_completed'         the last open stop of a route solved
//            'outbound_visit_clicked'  a place card opened from a route's end screen
//            'mission_start', 'mission_pass', 'mission_fail'
//                                      a street mission (street-missions.js; route = mission id)
//            'walk_start'              walk mode starts (main.js walk onEnter); type = the
//                                      HUD layout class, or 'legacy' without ?hud=2
//            'festa_find'              a festa token picked up or a seasonal stamp (?festas=1;
//                                      route = set id, stop = find id, type = 'find' | 'stamp')
//            'festa_set_done'          a festas set quiz stamped in the Caderneta (?festas=1;
//                                      route = set id, attempt = tries, type = 'gold' | 'plain')
//            'daily_done'              the Tarefa do dia done (?festas=1; route = daily id,
//                                      type = 'visit' | 'mission' | 'word' | 'find')
//            'mochila_open'            the Mochila sheet opens (?play3=mochila; type = the
//                                      section id it scrolled to, or null)
//            'place_visit'             a postcard granted in the walk (?play3=mochila; stop = the
//                                      place id, a landmark or a sight; route, attempt and type null)
//   city     city id, e.g. 'braga'
//   route    route id, e.g. 'two-thousand-years'
//   stop     landmark id of the stop, e.g. 'se-braga'; on festa_find the find id
//            (a festas find, not a landmark)
//            on place_visit the place id (a landmark id or a sight id)
//   attempt  tries it took to solve the stop (1 = right first time), on
//            quest_step_completed only
//   type     the stop's task type, on quest_step_completed:
//            'multiple_choice' | 'true_false' | 'find_on_map' | 'sequence' | 'visual_detail';
//            on walk_start the HUD layout class (docs/specs/play-mobile-v1.md 6.2):
//            'phone-p' | 'phone-l' | 'tablet' | 'desktop' | 'legacy'
//   lang     interface language: 'pt' | 'en' | 'ru'
export const EVENT = 'p3d:event';

export function emit(name, { city = null, route = null, stop = null, attempt = null, type = null, lang = null } = {}) {
  const detail = Object.freeze({ name, city, route, stop, attempt, type, lang });
  // a listener's error is reported by the browser, never thrown back here
  window.dispatchEvent(new CustomEvent(EVENT, { detail }));
  return detail;
}
