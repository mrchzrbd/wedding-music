import type { Lang } from "./model";

const AR = /[\u0600-\u06FF\u0750-\u077F]/;
const HY = /[\u0530-\u058F]/;
const LB_ARTISTS = /fairuz|fayrouz|wadih|safi|nancy ajram|wael kfoury|wael jassar|ragheb|alama|elissa|najwa karam|haifa|assi|hallani|fares karam|myriam fares|melhem|zein|amr diab|tamer hosny|mohamed (ramadan|hamaki|mounir)|marwan khoury|ziad rahbani|majida|julia boutros|sabah|kadim|saber rebai|rahbani|carole samaha|nawal|ramy ayach|joseph attieh|walid toufic|georges wassouf|fadel|abdel halim|um kulthum|oum kalthoum|warda|ehab tawfik|hakim|cheb|saad lamjarred|balti|dabke|zaffe|zaffet|darbuka|tabl/i;
const AM_ARTISTS = /harout|pamboukjian|\barame\b|sirusho|kochari|shalakho|armenchik|tata simonyan|aram asatryan|\bsevak\b|iveta|\bandre\b|lilit hovhannisyan|razmik amyan|arsen safaryan|forsh|el\s?bro|djivan|komitas|duduk|\bavo\b|ruben hakhverdyan|nune yesayan|christine pepelyan|super sako|mihran|karnig|leon nalbandyan|armenian/i;
const FR_GENRE = /fran[cç]ais|french|variet|chanson/i;
const FR_WORDS = /\b(le|la|les|je|tu|mon|ma|mes|de|des|du|une|est|pas|qui|toi|moi|amour|nous|vous|quand|tout|c'est|j'ai|l'|d')\b/i;

/** A first guess; anyone can change it with one tap. */
export function guessLang(t: { title: string; artist: string; genre?: string; album?: string }): Lang {
  const s = `${t.title} ${t.artist} ${t.album ?? ""}`;
  if (HY.test(s)) return "am";
  if (AM_ARTISTS.test(s)) return "am";
  if (AR.test(s)) return "lb";
  if (LB_ARTISTS.test(s) || /arab|khaleeji|tarab|levant|mahraganat/i.test(t.genre ?? "")) return "lb";
  if (FR_GENRE.test(t.genre ?? "")) return "fr";
  if (/(?:^|[^\p{L}])(?:aznavour|piaf|brel|dassin|goldman|sardou|cloclo|claude fran|johnny hallyday|stromae|angèle|angele|aya nakamura|zaz|indila|vianney|christophe ma|kendji|soprano|m pokora|louane|julien dor|clara luciani|dalida|gainsbourg|trenet|souchon|voulzy|cabrel|polnareff|gims|jul|ninho|images|patrick bruel|garou|vitaa|slimane|calogero|imp[ée]ratrice|bon entendeur|eddy de pretto|juliette armanet|pomme|la femme|polo & pan|christine and the queens|myl[èe]ne farmer|indochine|t[ée]l[ée]phone|louise attaque|niagara|vanessa paradis|france gall|sylvie vartan|fran[çc]oise hardy|jacques dutronc|michel (berger|sardou|delpech|polnareff)|matt pokora|amir|zazie|benjamin biolay|julien clerc|alain bashung|mc solaar|iam|ntm|orelsan|nekfeu|bigflo|pnl|damso|tayc|dadju|naza|keblack|hoshi|suzane|feder|kungs|martin solveig|bob sinclar|david guetta feat|fr[ée]d[ée]ric fran[çc]ois|charles trenet|yves montand|boris vian|serge lama|nino ferrer|lio|desireless|kyo|superbus|tryo|zebda|magic system|tal|jenifer|nolwenn|lara fabian|c[ée]line dion.*fran|pascal obispo|florent pagny|renaud|alain souchon)(?![\p{L}])/iu.test(t.artist)) return "fr";
  if (/[àâçéèêëîïôûùœ]/i.test(t.title) && !/[ñ¿¡ãõ]/i.test(t.title)) return "fr";
  if (FR_WORDS.test(t.title) && !/\b(the|you|love|me|my)\b/i.test(t.title)) return "fr";
  if (/[ñ¿¡áíóúãõ]/i.test(`${t.title} ${t.artist}`) || /\b(rosal[ií]a|bad bunny|j balvin|karol g|shakira|daddy yankee|luis fonsi|maluma|ozuna|enrique iglesias|marc anthony|gipsy kings|nusar3000|anitta|rauw alejandro|feid|becky g|camilo|sebasti[aá]n yatra|eros ramazzotti|laura pausini|andrea bocelli|tiziano ferro|m[aå]neskin|tarkan|helena paparizou)\b/i.test(t.artist)) return "other";
  if (/latin|reggaeton|salsa|bossa|brazil|flamenco|italian|greek|turkish|bollywood|afro/i.test(t.genre ?? "")) return "other";
  return "en";
}
