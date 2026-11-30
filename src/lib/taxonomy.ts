export type ListingKind =
  | 'equipment_hire'
  | 'equipment_sale'
  | 'professional'
  | 'facility'
  | 'location'
  | 'production_house';

export type PriceUnit = 'day' | 'hour' | 'shift' | 'project' | 'item';

export interface CategoryItem {
  key: string;
  label: string;
  keywords?: string[];
}

export interface SearchInterpretation {
  kind: ListingKind;
  kind_label: string;
  category: string;
  label: string;
  group: string;
}

export const KINDS: Record<ListingKind, string> = {
  equipment_hire: 'Equipment hire',
  equipment_sale: 'Equipment for sale',
  professional: 'Professionals & crew',
  facility: 'Studios & facilities',
  location: 'Shoot locations',
  production_house: 'Production companies',
};

export const KIND_SECTION: Record<ListingKind, string> = {
  equipment_hire: 'equipment',
  equipment_sale: 'equipment',
  professional: 'professional',
  facility: 'facility',
  location: 'location',
  production_house: 'production_house',
};

export const PRICE_UNIT_LABELS: Record<PriceUnit, string> = {
  day: '/ day',
  hour: '/ hour',
  shift: '/ shift',
  project: '/ project',
  item: '',
};

export const INDIAN_CITIES = [
  'Mumbai',
  'Delhi NCR',
  'Bengaluru',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Pune',
  'Kochi',
  'Jaipur',
  'Goa',
  'Ahmedabad',
  'Chandigarh',
];

export const TAXONOMY_SECTIONS: Record<
  string,
  Record<string, CategoryItem[]>
> = {
  equipment: {
    Camera: [
      { key: 'cinema-camera', label: 'Cinema cameras', keywords: ['camera', 'fx6', 'fx9', 'alexa', 'red', 'venice', 'komodo', 'burano'] },
      { key: 'lenses', label: 'Lenses', keywords: ['lens', 'lenses', 'anamorphic', 'prime', 'zoom', 'cooke', 'zeiss', 'arri'] },
      { key: 'camera-support', label: 'Camera support & stabilisers', keywords: ['camera', 'tripod', 'gimbal', 'ronin', 'steadicam', 'fluid head', 'easyrig'] },
      { key: 'drones', label: 'Drones & aerial', keywords: ['drone', 'aerial', 'inspire', 'mavic', 'fpv'] },
      { key: 'monitors', label: 'Monitors & video village', keywords: ['monitor', 'smallhd', 'atomos', 'teradek', 'director monitor'] },
      { key: 'wireless-video', label: 'Wireless video', keywords: ['wireless', 'teradek', 'hollyland', 'vaxis'] },
      { key: 'focus-control', label: 'Follow focus & lens control', keywords: ['focus', 'wcu4', 'hi-5', 'nucleus', 'fiz'] },
    ],
    'Lighting & grip': [
      { key: 'led-lights', label: 'LED lights', keywords: ['light', 'lights', 'aputure', 'nanlite', 'skypanel', 'astera', 'tube'] },
      { key: 'hmi-lights', label: 'HMI & tungsten', keywords: ['light', 'lights', 'hmi', 'arri', 'm18', 'm40', 'tungsten'] },
      { key: 'light-modifiers', label: 'Modifiers & diffusion', keywords: ['light', 'lights', 'softbox', 'scrim', 'butterfly', 'flags', 'diffusion'] },
      { key: 'grip', label: 'Grip equipment', keywords: ['grip', 'c-stand', 'dolly', 'jib', 'crane', 'dana dolly', 'track'] },
      { key: 'generators', label: 'Generators & power', keywords: ['generator', 'power', 'van', 'genset', 'eco-flow'] },
    ],
    Audio: [
      { key: 'microphones', label: 'Microphones', keywords: ['microphone', 'mic', 'sennheiser', 'schoeps', 'boom', 'lavalier'] },
      { key: 'audio-recorders', label: 'Audio recorders & mixers', keywords: ['audio', 'recorder', 'sound devices', 'zoom', 'mixer'] },
      { key: 'wireless-audio', label: 'Wireless audio', keywords: ['microphone', 'wireless', 'lectrosonics', 'wisycom', 'g4'] },
      { key: 'pa-systems', label: 'PA & event sound', keywords: ['speaker', 'pa', 'sound system', 'playback'] },
    ],
    Stills: [
      { key: 'stills-cameras', label: 'Still cameras', keywords: ['camera', 'stills', 'sony a7', 'canon r5', 'hasselblad', 'phase one'] },
      { key: 'flash-strobes', label: 'Flash & strobes', keywords: ['flash', 'strobe', 'profoto', 'broncolor', 'godox'] },
      { key: 'tethering', label: 'Tethering & capture', keywords: ['tether', 'capture one', 'digi plate', 'macbook'] },
      { key: 'backdrops', label: 'Backdrops & product tables', keywords: ['backdrop', 'canvas', 'seamless', 'paper roll'] },
    ],
    'Live streaming & broadcast': [
      { key: 'streaming-kits', label: 'Streaming kits', keywords: ['live stream', 'streaming', 'atem', 'obs', 'vmix'] },
      { key: 'switchers', label: 'Vision switchers', keywords: ['live stream', 'switcher', 'blackmagic', 'atem', 'tricaster'] },
      { key: 'ptz-cameras', label: 'PTZ & broadcast cameras', keywords: ['camera', 'live stream', 'ptz', 'broadcast'] },
      { key: 'bonded-internet', label: 'Bonded internet', keywords: ['live stream', 'liveu', 'peplink', 'bonded'] },
    ],
  },
  professional: {
    'Camera & cinematography': [
      { key: 'cinematographer', label: 'Cinematographer / DOP', keywords: ['cinematographer', 'dop', 'dp', 'camera'] },
      { key: 'focus-puller', label: 'Focus puller / 1st AC', keywords: ['focus puller', '1st ac', 'camera'] },
      { key: 'dit', label: 'DIT (Digital Imaging Tech)', keywords: ['dit', 'data wrangler'] },
      { key: 'drone-pilot', label: 'Drone pilot', keywords: ['drone', 'fpv pilot', 'aerial'] },
      { key: 'steadicam-operator', label: 'Steadicam operator', keywords: ['steadicam', 'trinity', 'gimbal operator'] },
    ],
    'Direction & production': [
      { key: 'director', label: 'Director', keywords: ['director', 'ad film', 'filmmaker'] },
      { key: 'assistant-director', label: 'Assistant director (1st AD)', keywords: ['ad', 'assistant director'] },
      { key: 'line-producer', label: 'Line producer', keywords: ['producer', 'line producer', 'fixer'] },
      { key: 'production-designer', label: 'Production designer', keywords: ['art director', 'production designer', 'set'] },
    ],
    'Lighting & sound crew': [
      { key: 'gaffer', label: 'Gaffer', keywords: ['gaffer', 'lights', 'lighting'] },
      { key: 'key-grip', label: 'Key grip', keywords: ['key grip', 'grip', 'rigging'] },
      { key: 'sound-recordist', label: 'Location sound recordist', keywords: ['sound', 'microphone', 'audio', 'boom operator'] },
    ],
    'Post production & photography': [
      { key: 'editor', label: 'Film & commercial editor', keywords: ['editor', 'premiere', 'avid', 'offline'] },
      { key: 'colourist', label: 'DI Colourist', keywords: ['colourist', 'colorist', 'davinci resolve', 'grading'] },
      { key: 'wedding-photographer', label: 'Wedding photographer & film crew', keywords: ['wedding', 'photographer', 'pre-wedding'] },
      { key: 'streaming-technician', label: 'Live streaming technical director', keywords: ['live stream', 'streaming', 'broadcast'] },
    ],
  },
  facility: {
    'Shooting studios': [
      { key: 'shooting-studio', label: 'Shooting studio', keywords: ['studio', 'shoot floor', 'indoor'] },
      { key: 'sound-stage', label: 'Sound stage', keywords: ['studio', 'sound stage', 'acoustic'] },
      { key: 'cyclorama-studio', label: 'Cyclorama / infinity wall studio', keywords: ['studio', 'cyc', 'cyclorama', 'white floor'] },
      { key: 'chroma-studio', label: 'Green screen / chroma studio', keywords: ['studio', 'green screen', 'chroma', 'vfx'] },
      { key: 'podcast-studio', label: 'Podcast & video interview studio', keywords: ['studio', 'podcast', 'vodcast', 'microphone'] },
    ],
    'Post production facilities': [
      { key: 'grading-suite', label: 'Grading / DI theatre', keywords: ['grading', 'di suite', 'colour'] },
      { key: 'dubbing-studio', label: 'Dubbing & ADR studio', keywords: ['dubbing', 'adr', 'voiceover', 'mixing'] },
      { key: 'edit-suite', label: 'Offline / online edit suite', keywords: ['edit suite', 'post studio'] },
    ],
  },
  location: {
    'Homes & heritage': [
      { key: 'farmhouse', label: 'Farmhouse / estate stay', keywords: ['farmhouse', 'villa', 'pool', 'lawn', 'wedding'] },
      { key: 'haveli', label: 'Heritage house / haveli', keywords: ['haveli', 'heritage', 'palace', 'wedding'] },
      { key: 'villa', label: 'Modern villa / bungalow', keywords: ['villa', 'bungalow', 'house', 'apartment'] },
    ],
    'Commercial & urban': [
      { key: 'warehouse', label: 'Industrial warehouse / loft', keywords: ['warehouse', 'industrial', 'factory', 'music video'] },
      { key: 'rooftop', label: 'Rooftop / skyline terrace', keywords: ['rooftop', 'terrace', 'cafe'] },
      { key: 'office', label: 'Corporate office / boardroom', keywords: ['office', 'corporate', 'hospital'] },
    ],
  },
  production_house: {
    'Companies & teams': [
      { key: 'production-house', label: 'Full-service production house', keywords: ['production', 'line production', 'agency'] },
      { key: 'post-house', label: 'Post production & DI studio', keywords: ['post house', 'vfx', 'di'] },
      { key: 'wedding-company', label: 'Wedding film production company', keywords: ['wedding', 'cinematic wedding'] },
      { key: 'streaming-company', label: 'Multi-cam live broadcast partner', keywords: ['live stream', 'ob van', 'event broadcast'] },
    ],
  },
};

export function getKindLabel(kind: string): string {
  return KINDS[kind as ListingKind] || kind;
}

export function getCategoriesForKind(
  kind: ListingKind
): Record<string, CategoryItem[]> {
  const sectionKey = KIND_SECTION[kind];
  return TAXONOMY_SECTIONS[sectionKey] || {};
}

export function getCategoryLabel(categoryKey: string): string {
  for (const section of Object.values(TAXONOMY_SECTIONS)) {
    for (const items of Object.values(section)) {
      const found = items.find((item) => item.key === categoryKey);
      if (found) return found.label;
    }
  }
  return categoryKey;
}

export function interpretSearchQuery(rawQuery: string): {
  cleanedQuery: string;
  detected_city: string | null;
  interpretations: SearchInterpretation[];
} {
  const q = rawQuery.trim();
  if (!q) {
    return { cleanedQuery: '', detected_city: null, interpretations: [] };
  }

  let detectedCity: string | null = null;
  let searchPart = q;

  for (const city of INDIAN_CITIES) {
    const regex = new RegExp(`\\b(?:in\\s+)?${city}\\b`, 'i');
    if (regex.test(searchPart)) {
      detectedCity = city;
      searchPart = searchPart.replace(regex, '').trim();
      break;
    }
  }

  const lower = (searchPart || q).toLowerCase();
  const interpretations: SearchInterpretation[] = [];

  const kindsOrder: ListingKind[] = [
    'equipment_hire',
    'equipment_sale',
    'professional',
    'facility',
    'location',
    'production_house',
  ];

  for (const kind of kindsOrder) {
    const groups = getCategoriesForKind(kind);
    for (const [groupName, items] of Object.entries(groups)) {
      for (const item of items) {
        const matchesLabel = item.label.toLowerCase().includes(lower);
        const matchesKey = item.key.toLowerCase().includes(lower);
        const matchesGroup = groupName.toLowerCase().includes(lower);
        const matchesKeyword = (item.keywords || []).some(
          (kw) => kw.toLowerCase().includes(lower) || lower.includes(kw.toLowerCase())
        );

        if (matchesLabel || matchesKey || matchesGroup || matchesKeyword) {
          interpretations.push({
            kind,
            kind_label: KINDS[kind],
            category: item.key,
            label: item.label,
            group: groupName,
          });
        }
      }
    }
  }

  return {
    cleanedQuery: searchPart || q,
    detected_city: detectedCity,
    interpretations: interpretations.slice(0, 9),
  };
}
