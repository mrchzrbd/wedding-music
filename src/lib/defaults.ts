import type { Lang, Segment, Space } from "./model";

/**
 * The first run of show. Everything here can be edited in the app;
 * times are a sensible guess for a July evening near Paris (sunset ~21:55).
 */
export const DEFAULT_SEGMENTS: Segment[] = [
  { id: "ceremony", name: "Ceremony", start: "16:00", minutes: 20, energy: [1, 2], icon: "ring", mood: "Entrance, signing and the walk out. Check with the church what they allow.", songs: [] },
  { id: "cocktail", name: "Cocktail", start: "18:30", minutes: 90, energy: [2, 3], icon: "sun", mood: "Sunny and light while people arrive: lounge, bossa, acoustic covers, oud.", songs: [] },
  { id: "entrance", name: "Entrance (zaffe)", start: "20:00", minutes: 10, energy: [5, 5], icon: "sparkle", mood: "The zaffe: drums and the couple walking in.", songs: [] },
  { id: "dinner", name: "Dinner", start: "20:15", minutes: 100, energy: [1, 2], icon: "fork", mood: "Background for talking: Fairuz, chanson, soft classics.", songs: [] },
  { id: "first-dance", name: "First dance", start: "22:00", minutes: 5, energy: [2, 3], icon: "heart", mood: "One song. Note where the DJ should cut it.", songs: [] },
  { id: "party", name: "Dance & party", start: "22:15", minutes: 180, energy: [4, 5], icon: "bolt", mood: "The big hits in all four languages.", songs: [] },
  { id: "dabke", name: "Dabke & circle dances", start: "23:00", minutes: 30, energy: [5, 5], icon: "users", mood: "Dabke, Kochari, Shalakho.", songs: [] },
  { id: "slow", name: "Slow songs", start: "01:00", minutes: 15, energy: [2, 2], icon: "moon", mood: "A breather for couples.", songs: [] },
  { id: "last", name: "Last song", start: "02:00", minutes: 5, energy: [3, 5], icon: "star", mood: "The one everyone sings together.", songs: [] },
  { id: "brunch", name: "Brunch (next day)", start: "12:00", minutes: 120, energy: [1, 3], icon: "sun", mood: "Easy Sunday morning music.", songs: [] },
];

export function freshSpace(): Space {
  return {
    v: 2,
    title: "Wedding music",
    date: "2027-07-17",
    venue: "Le Plessis-Robinson & Limours",
    people: [],
    songs: [],
    segments: DEFAULT_SEGMENTS.map((s) => ({ ...s, songs: [] })),
    banned: [],
    activity: [],
    settings: { country: "fr" },
  };
}

/** Starter searches: real Apple Music searches, not a fixed list, so results stay current. */
export const STARTERS: { label: string; q: string; lang: Lang; segment: string }[] = [
  { label: "Lebanese zaffe", q: "zaffe", lang: "lb", segment: "entrance" },
  { label: "Wedding zaffe drums", q: "zaffet el arous", lang: "lb", segment: "entrance" },
  { label: "Dabke", q: "dabke", lang: "lb", segment: "dabke" },
  { label: "Fairuz", q: "Fairuz", lang: "lb", segment: "dinner" },
  { label: "Wadih El Safi", q: "Wadih El Safi", lang: "lb", segment: "dinner" },
  { label: "Nancy Ajram", q: "Nancy Ajram", lang: "lb", segment: "party" },
  { label: "Wael Kfoury", q: "Wael Kfoury", lang: "lb", segment: "slow" },
  { label: "Amr Diab", q: "Amr Diab", lang: "lb", segment: "party" },
  { label: "Kochari", q: "Kochari", lang: "am", segment: "dabke" },
  { label: "Shalakho", q: "Shalakho", lang: "am", segment: "dabke" },
  { label: "Armenian wedding", q: "Armenian wedding dance", lang: "am", segment: "dabke" },
  { label: "Harout Pamboukjian", q: "Harout Pamboukjian", lang: "am", segment: "party" },
  { label: "Charles Aznavour", q: "Charles Aznavour", lang: "fr", segment: "dinner" },
  { label: "Chanson for dinner", q: "chanson française jazz", lang: "fr", segment: "dinner" },
  { label: "French party classics", q: "Claude François", lang: "fr", segment: "party" },
  { label: "Stromae", q: "Stromae", lang: "fr", segment: "party" },
  { label: "Joe Dassin", q: "Joe Dassin", lang: "fr", segment: "party" },
  { label: "Jazz brunch", q: "jazz brunch", lang: "en", segment: "brunch" },
  { label: "Fairuz mornings", q: "Fairuz morning", lang: "lb", segment: "brunch" },
  { label: "Bossa for cocktails", q: "bossa nova covers", lang: "other", segment: "cocktail" },
  { label: "Acoustic covers", q: "acoustic wedding covers", lang: "en", segment: "cocktail" },
  { label: "Motown", q: "Motown classics", lang: "en", segment: "party" },
  { label: "First dance ballads", q: "first dance love song", lang: "en", segment: "first-dance" },
  { label: "Disco", q: "disco classics", lang: "en", segment: "party" },
];

/** Apple Music charts by storefront. */
export const CHARTS: { cc: string; label: string; lang: Lang }[] = [
  { cc: "lb", label: "Lebanon", lang: "lb" },
  { cc: "am", label: "Armenia", lang: "am" },
  { cc: "fr", label: "France", lang: "fr" },
  { cc: "gb", label: "UK", lang: "en" },
  { cc: "us", label: "US", lang: "en" },
];
