import { C } from './tokens.js';
// ---------------------------------------------------------------------------
// Artist cards (docs/04) + the "Hanga indirimbo yawe" partnership info.
// Data only: every card is built from the songs in the player's library.
// ---------------------------------------------------------------------------

import * as library from './library.js';
import { CONFIG } from './config.js';

// Short, original blurbs per artist. Kept in one place so a real label can
// review or replace them before publishing.
const BIOS = {
  'ISHEMA Ensemble': { style: 'Ingoma', color: C.hex1e88e5, note: 'Live drum ensemble rooted in ingoma rhythms.' },
  'Amahoro Beats': { style: 'Afrobeat', color: C.hexfdd835, note: 'Modern Kigali afro grooves with pentatonic melodies.' },
  'Inanga Project': { style: 'Inanga', color: C.hex43a047, note: 'Flowing inanga arpeggios and traditional song.' },
  'Umuseke Trio': { style: 'Gakondo', color: C.hexe53935, note: 'Gakondo trio with umuduri and voice.' },
  'Abakondera': { style: 'Amakondera', color: C.hexfb8c00, note: 'Horn-led amakondera ensemble.' },
  'Kigali Waves': { style: 'Modern', color: C.hex8e24aa, note: 'Contemporary producers blending trap and traditional.' },
  'Intore Drummers': { style: 'Intore', color: C.hex00897b, note: 'Intore-inspired drumming and dance.' }
};

export const PARTNER_INFO = {
  email: CONFIG.partnerEmail,
  isPlaceholder: CONFIG.partnerEmailIsPlaceholder,
  // Revenue share headline shown in the sheet; final terms live in the
  // artist agreement checklist (docs/07 / ARTIST_AGREEMENT_CHECKLIST.md).
  revenueShare: '50/50',
  pitchRw: 'Uri umuhanzi cyangwa utunze uburenganzira bw\u2019indirimbo? Twandikire tugushyire mu mukino. Dufatanyije ku nyungu 50/50.',
  pitchEn: 'Are you an artist or a rights holder? Write to us to feature your music in the game. We share revenue 50/50.'
};

/** Build one card per artist from the imported library songs. */
export function getArtistCards() {
  const map = new Map();
  for (const song of library.getLibrary()) {
    const artist = song.artist || 'Unknown';
    if (!map.has(artist)) {
      const bio = BIOS[artist] || { style: song.genre || 'Other', color: C.hex546e7a, note: 'Artist in your library.' };
      map.set(artist, {
        name: artist,
        style: bio.style,
        color: bio.color,
        bio: bio.note,
        songs: [],
        songCount: 0
      });
    }
    const card = map.get(artist);
    card.songs.push({ id: song.id, title: song.title, genre: song.genre, bpm: song.bpm });
    card.songCount = card.songs.length;
  }
  return Array.from(map.values()).sort((a, b) => b.songCount - a.songCount);
}

export function getArtistCard(name) {
  return getArtistCards().find((c) => c.name === name) || null;
}
