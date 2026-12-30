export interface InitialSoundIdentitySeed {
  projectSlug: string;
  sectionTitle: string;
  essence: string;
  influences: string;
  primaryGenres: string[];
  secondaryGenres: string[];
  productionCharacteristics: string;
  vocals: string;
  instrumentation: string;
  atmosphere: string;
  experience: string | null;
  highlights: string[];
  isPublished: boolean;
}

export const INITIAL_SOUND_IDENTITIES: InitialSoundIdentitySeed[] = [
  {
    projectSlug: 'endyx',
    sectionTitle: 'A Sonic Identity Beyond Boundaries',
    essence:
      'ENDYX explores electronic music through a futuristic and cinematic perspective, combining powerful rhythms, immersive sound design and expressive musical elements. Its identity moves across different electronic genres while maintaining a distinctive, energetic and forward-looking character.',
    influences:
      'Contemporary electronic music, techno culture, dance music, cinematic sound design and modern club production.',
    primaryGenres: ['Techno', 'Hard Techno', 'Dance'],
    secondaryGenres: ['Hard Dance', 'Drum and Bass', 'Electronic'],
    productionCharacteristics:
      'Powerful kick drums, driving basslines, aggressive and atmospheric synthesizers, rhythmic transitions, dramatic builds, precise cuts and cinematic arrangements.',
    vocals:
      'Deep male baritone vocals, expressive female vocals, spoken narration, theatrical delivery and processed vocal textures, depending on the musical release.',
    instrumentation:
      'Electronic drums, synthesizers, basslines, arpeggiators, atmospheric textures, percussion and sound-design elements.',
    atmosphere:
      'Futuristic, intense, immersive, dramatic and energetic. Music designed to create a strong emotional and physical connection with the listener.',
    experience: null,
    highlights: [
      'Futuristic electronic identity.',
      'Cinematic sound design.',
      'Strong rhythmic structures.',
      'Versatility across electronic subgenres.',
    ],
    isPublished: true,
  },
  {
    projectSlug: 'orvixi',
    sectionTitle: 'Modern Roots, Contemporary Energy',
    essence:
      'ORVIXI brings reggae and ska into a contemporary musical context, combining recognizable rhythmic roots with modern arrangements, expressive melodies and a distinctive Brazilian perspective.',
    influences:
      'Reggae, ska, contemporary Brazilian music, alternative sounds and modern pop-rock arrangements.',
    primaryGenres: ['Reggae', 'Ska'],
    secondaryGenres: ['Alternative', 'Pop Rock', 'Dub'],
    productionCharacteristics:
      'Groove-driven arrangements, melodic basslines, rhythmic guitars, keyboards, organic percussion and modern production techniques.',
    vocals:
      'Expressive melodic vocals, accessible melodies, conversational phrasing and harmonies that reinforce the identity of each song.',
    instrumentation:
      'Bass, drums, rhythmic guitars, keyboards, brass elements, percussion and atmospheric production textures.',
    atmosphere:
      'Warm, vibrant, relaxed and energetic. Music that combines positive energy, movement, identity and contemporary expression.',
    experience: null,
    highlights: [
      'Modern reggae and ska.',
      'Strong rhythmic grooves.',
      'Contemporary arrangements.',
      'Brazilian musical perspective.',
    ],
    isPublished: true,
  },
  {
    projectSlug: 'grito-220',
    sectionTitle: 'Raw Energy. Unfiltered Expression.',
    essence:
      'GRITO 220 represents an alternative musical identity built around attitude, freedom of expression and raw energy. Its sound explores punk and alternative rock with direct compositions and a strong personality.',
    influences:
      'Punk rock, alternative rock, underground culture, independent music and urban counterculture.',
    primaryGenres: ['Punk Rock', 'Alternative Rock'],
    secondaryGenres: ['Garage Rock', 'Post-Punk', 'Indie Rock'],
    productionCharacteristics:
      'Direct arrangements, energetic guitars, expressive drums, strong rhythmic sections, distorted textures and dynamic vocal performances.',
    vocals:
      'Intense, expressive and direct vocals, with emphasis on personality, emotional delivery and authenticity.',
    instrumentation:
      'Electric guitars, bass, drums, distortion, alternative textures and occasional electronic elements.',
    atmosphere: 'Urban, rebellious, raw, energetic and uncompromising.',
    experience: null,
    highlights: [
      'Alternative attitude.',
      'Raw musical expression.',
      'Energetic arrangements.',
      'Independent identity.',
    ],
    isPublished: true,
  },
  {
    projectSlug: 'luninho-kids',
    sectionTitle: 'Music, Imagination and Childhood',
    essence:
      'Luninho Kids creates music for children through playful melodies, imaginative storytelling and accessible arrangements. Its identity combines entertainment, creativity and positive experiences for children and families.',
    influences:
      "Children's pop, playful musical arrangements, educational music, storytelling and contemporary family entertainment.",
    primaryGenres: ["Children's Music", "Children's Pop"],
    secondaryGenres: ['Pop', 'Educational', 'Dance'],
    productionCharacteristics:
      'Catchy melodies, colorful arrangements, accessible rhythms, playful sound effects, memorable choruses and clear musical structures.',
    vocals:
      'Friendly, expressive and accessible vocals, with emphasis on intelligibility, interaction and joyful delivery.',
    instrumentation:
      'Keyboards, synthesizers, acoustic instruments, percussion, playful sound effects and melodic arrangements.',
    atmosphere:
      'Joyful, imaginative, welcoming, colorful and educational, encouraging children to sing, play, learn and explore.',
    experience: null,
    highlights: [
      'Playful musical storytelling.',
      'Memorable melodies.',
      'Family-friendly content.',
      'Creativity and imagination.',
    ],
    isPublished: true,
  },
];
