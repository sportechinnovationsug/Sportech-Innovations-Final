import { SegmentDefinition, ShopProduct, SportDefinition } from '../types';

export const SPORTS_LIST: SportDefinition[] = [
  {
    id: 'football',
    name: 'Football / Soccer',
    icon: 'football',
    description:
      'Matchday cleats, competition match balls, team training ladders, agility cones, and athlete travel tracksuits.',
  },
  {
    id: 'running',
    name: 'Running & Athletics',
    icon: 'running',
    description:
      'Carbon-plated marathon shoes, lightweight hydration vests, high-altitude windrunners, and pacing accessories.',
  },
  {
    id: 'basketball',
    name: 'Basketball & Court',
    icon: 'basketball',
    description:
      'Official composite match basketballs, high-grip court sneakers, shooter sleeves, and warmup gear.',
  },
  {
    id: 'gym',
    name: 'Gym & Powerlifting',
    icon: 'gym',
    description:
      'Competition 10mm lever belts, adjustable dumbbells, high-density workout mats, 7mm knee sleeves, and heavy bands.',
  },
  {
    id: 'combat',
    name: 'Boxing & Combat',
    icon: 'combat',
    description:
      'Leather sparring gloves, high-speed cable jump ropes, hand wraps, mouthguards, and corner gear.',
  },
  {
    id: 'rugby',
    name: 'Rugby & Field Sports',
    icon: 'rugby',
    description:
      'World Rugby approved impact headguards, match tackle equipment, grip mouthguards, and field boots.',
  },
  {
    id: 'tennis',
    name: 'Tennis & Racquet',
    icon: 'tennis',
    description:
      'Tournament graphite racquets, high-pressure championship balls, vibration dampeners, and court apparel.',
  },
  {
    id: 'cycling',
    name: 'Cycling & Outdoor',
    icon: 'cycling',
    description:
      'Aero cycling helmets, UV protective arm sleeves, insulated squeeze bottles, and tool saddle packs.',
  },
  {
    id: 'other',
    name: 'Multi-Sport & Accessories',
    icon: 'other',
    description:
      'Universal athlete gym duffels, sports grip socks, sports towels, digital stopwatches, and recovery massage guns.',
  },
];

export const SEGMENTS_LIST: SegmentDefinition[] = [
  {
    id: 'training_gear',
    name: 'Training & Conditioning',
    description: 'Agility ladders, cones, weights, resistance bands, jump ropes, and lifting accessories.',
    badge: 'Training',
  },
  {
    id: 'match_equipment',
    name: 'Match & Pitch Equipment',
    description: 'Competition balls, boots, spikes, racquets, headgear, and pitch gear.',
    badge: 'Matchday',
  },
  {
    id: 'off_pitch_wear',
    name: 'Off-The-Pitch Wear',
    description: 'Warmup tracksuits, athlete travel hoodies, team joggers, and presentation apparel.',
    badge: 'Off-Pitch',
  },
  {
    id: 'recovery_gear',
    name: 'Recovery & Mobility',
    description: 'Percussion massage guns, foam rollers, ice compression, and joint braces.',
    badge: 'Recovery',
  },
  {
    id: 'other',
    name: 'Athlete Accessories',
    description: 'Grip socks, athlete backpacks, water bottles, captain armbands, and ball pumps.',
    badge: 'Gear & Accs',
  },
];

export const INITIAL_SHOP_PRODUCTS: ShopProduct[] = [];

export const UGANDAN_DISTRICTS = [
  { name: 'Kampala Central (City / Nakasero / Kololo)', fee: 5000 },
  { name: 'Kampala (Lugogo, Naguru, Bugolobi, Ntinda)', fee: 7000 },
  { name: 'Kampala Outer (Rubaga, Kawempe, Makindye)', fee: 8000 },
  { name: 'Wakiso / Entebbe / Nansana', fee: 12000 },
  { name: 'Mukono Sports Complex Region', fee: 15000 },
  { name: 'Jinja Sports Hub', fee: 18000 },
  { name: 'Mbarara / Western Uganda Hub', fee: 25000 },
  { name: 'Gulu / Northern Uganda Hub', fee: 28000 },
  { name: 'Kapchorwa High-Altitude Training Camp Delivery', fee: 30000 },
];
