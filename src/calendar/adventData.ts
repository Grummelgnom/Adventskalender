/**
 * Modularer Inhalt für alle 24 Türchen des 3D-Adventskalenders.
 *
 * Struktur: `doorsContent` ist ein übersichtliches Objekt mit den Schlüsseln 1 bis 24.
 * Jedes Türchen kann optional ein `riddle` (Rätsel vor dem Öffnen) und ein
 * `reward` (Belohnungs-Fenster mit Audio-Player und Weihnachtsgruß) enthalten.
 * Die übrigen 23 Türchen lassen sich später einfach nach demselben Muster ergänzen.
 */

export type SurpriseType =
  | 'gift'
  | 'snowman'
  | 'bell'
  | 'candycane'
  | 'candle'
  | 'bauble'
  | 'minitree'
  | 'drum';

export type DoorTheme = 'crimson' | 'spruce' | 'midnight' | 'gold';

export interface RiddleOption {
  id: string;
  label: string;
}

export interface DoorRiddle {
  question: string;
  options: RiddleOption[];
  correctOptionId: string;
  wrongHint: string;
}

export interface DoorAudioTrack {
  label: string;
  url: string;
}

export interface DoorReward {
  title: string;
  greeting: string;
  audioLabel?: string;
  audioUrl?: string;
  audioTracks?: DoorAudioTrack[];
  videoLabel?: string;
  videoUrl?: string;
}

export interface DoorFinaleConfig {
  title: string;
  intro: string;
}

export interface DoorContent {
  day: number;
  title: string;
  message: string;
  surpriseType: SurpriseType;
  theme: DoorTheme;
  riddle?: DoorRiddle;
  finale?: DoorFinaleConfig;
  reward?: DoorReward;
}

/**
 * Zentrale Konfigurationsstruktur `doorsContent = { 1: { ... }, ... }`.
 * Hier lassen sich die Inhalte (Texte, Rätsel, Audio-Dateien) für jedes
 * einzelne Türchen sauber gepflegt hinzufügen oder anpassen.
 */
export const doorsContent: Record<number, DoorContent> = {
  1: {
    day: 1,
    title: 'Der erste Adventstag',
    message: 'Willkommen im Dezember! Möge der erste Lichterglanz deinen Winter erhellen.',
    surpriseType: 'candle',
    theme: 'crimson',
    riddle: {
      question:
        'Ich trage einen langen Bart, bin aber kein Zausel-Bär. Ich packe Geschenke ein und reise quer durchs Meer. Wer bin ich?',
      options: [
        { id: 'A', label: 'A: Ein verirrter Pinguin' },
        { id: 'B', label: 'B: Der Weihnachtsmann' },
        { id: 'C', label: 'C: Gockel auf Abwegen' },
      ],
      correctOptionId: 'B',
      wrongHint: 'Knapp daneben! Versuch es noch einmal.',
    },
    reward: {
      title: 'Belohnung für Türchen 1',
      greeting:
        'Richtig geraten! Frohen 1. Dezember — genieße das warme Kerzenlicht, starte ganz entspannt in die Adventszeit und lausche deiner ersten kleinen Weihnachtsüberraschung.',
      audioUrl: '/assets/aistudio/1-12-2026_0e8300e2.mp3',
    },
  },
  2: {
    day: 2,
    title: 'Süße Vorfreude',
    message: 'Platzhalter-Überraschung für Tag 2: Eine festliche Zuckerstange für zwischendurch.',
    surpriseType: 'candycane',
    theme: 'spruce',
  },
  3: {
    day: 3,
    title: 'Kleiner Wintergruß',
    message: 'Platzhalter-Überraschung für Tag 3: Ein fröhlicher Schneemann winkt dir aus dem Baum zu.',
    surpriseType: 'snowman',
    theme: 'midnight',
  },
  4: {
    day: 4,
    title: 'Glanzvolle Kugel',
    message: 'Platzhalter-Überraschung für Tag 4: Eine handverzierte Christbaumkugel funkelt im Licht.',
    surpriseType: 'bauble',
    theme: 'gold',
  },
  5: {
    day: 5,
    title: 'Klingende Vorzeit',
    message: 'Platzhalter-Überraschung für Tag 5: Ein kleines goldenes Glöckchen läutet den Abend ein.',
    surpriseType: 'bell',
    theme: 'crimson',
  },
  6: {
    day: 6,
    title: 'Nikolaustag',
    message: 'Fröhlichen Nikolaustag! Ein liebevoll verpacktes Päckchen wartet hinter dieser Tür.',
    surpriseType: 'gift',
    theme: 'spruce',
  },
  7: {
    day: 7,
    title: 'Tannengrün',
    message: 'Platzhalter-Überraschung für Tag 7: Ein winziges Bäumchen als Symbol für Gemütlichkeit.',
    surpriseType: 'minitree',
    theme: 'midnight',
  },
  8: {
    day: 8,
    title: 'Festlicher Takt',
    message: 'Platzhalter-Überraschung für Tag 8: Eine kleine Weihnachtstrommel spielt eine leise Melodie.',
    surpriseType: 'drum',
    theme: 'gold',
  },
  9: {
    day: 9,
    title: 'Kerzenschein',
    message: 'Platzhalter-Überraschung für Tag 9: Nimm dir heute fünf Minuten Ruhe bei warmem Kerzenlicht.',
    surpriseType: 'candle',
    theme: 'crimson',
  },
  10: {
    day: 10,
    title: 'Zuckersüßes Detail',
    message: 'Platzhalter-Überraschung für Tag 10: Eine gestreifte Zuckerstange als kleiner Glücksbringer.',
    surpriseType: 'candycane',
    theme: 'spruce',
  },
  11: {
    day: 11,
    title: 'Winterwunder',
    message: 'Platzhalter-Überraschung für Tag 11: Draußen tanzen die Schneeflocken im Abendwind.',
    surpriseType: 'snowman',
    theme: 'midnight',
  },
  12: {
    day: 12,
    title: 'Halbzeit im Advent',
    message: 'Schon die Hälfte der Türchen! Ein funkelnder Sternenanhänger feiert die Mitte des Dezembers.',
    surpriseType: 'bauble',
    theme: 'gold',
  },
  13: {
    day: 13,
    title: 'Silberner Klang',
    message: 'Platzhalter-Überraschung für Tag 13: Ein zarter Glockenklang begleitet dich durch den Tag.',
    surpriseType: 'bell',
    theme: 'crimson',
  },
  14: {
    day: 14,
    title: 'Kleine Aufmerksamkeit',
    message: 'Platzhalter-Überraschung für Tag 14: Hinter der Tür verbirgt sich ein festliches Geschenk.',
    surpriseType: 'gift',
    theme: 'spruce',
  },
  15: {
    day: 15,
    title: 'Winterwald',
    message: 'Platzhalter-Überraschung für Tag 15: Der Duft von frischen Tannennadeln liegt in der Luft.',
    surpriseType: 'minitree',
    theme: 'midnight',
  },
  16: {
    day: 16,
    title: 'Rhythmus des Winters',
    message: 'Platzhalter-Überraschung für Tag 16: Eine bunte Spielzeugtrommel aus der Weihnachtswerkstatt.',
    surpriseType: 'drum',
    theme: 'gold',
  },
  17: {
    day: 17,
    title: 'Warmes Licht',
    message: 'Platzhalter-Überraschung für Tag 17: Eine flackernde Kerze spendet Geborgenheit.',
    surpriseType: 'candle',
    theme: 'crimson',
  },
  18: {
    day: 18,
    title: 'Pfefferminzzauber',
    message: 'Platzhalter-Überraschung für Tag 18: Eine klassische Zuckerstange wartet auf dich.',
    surpriseType: 'candycane',
    theme: 'spruce',
  },
  19: {
    day: 19,
    title: 'Frostiger Freund',
    message: 'Platzhalter-Überraschung für Tag 19: Ein kleiner Schneemann mit Zylinder und Schal.',
    surpriseType: 'snowman',
    theme: 'midnight',
  },
  20: {
    day: 20,
    title: 'Festtagsglanz',
    message: 'Platzhalter-Überraschung für Tag 20: Eine tiefrote Glaskugel reflektiert die Lichter.',
    surpriseType: 'bauble',
    theme: 'gold',
  },
  21: {
    day: 21,
    title: 'Wintersonnenwende',
    message: 'Ab heute werden die Tage wieder länger. Ein goldenes Glöckchen begrüßt das neue Licht.',
    surpriseType: 'bell',
    theme: 'crimson',
    reward: {
      title: 'Wintersonnenwende · Lieder & Video für Türchen 21',
      greeting:
        '21. Dezember — heute ist Wintersonnenwende, die längste Nacht weicht langsam dem neuen Licht. Hier warten zwei strahlende Versionen deines heutigen Liedes und ein besonderes Wintersonnenwende-Video mit Zausel, Elmo, Krümelmonster und dem kleinen grauen Häschen auf dich, liebe Andrea!',
      audioTracks: [
        {
          label: 'Version 1 · 21. Dezember (Männerstimme)',
          url: 'assets/aistudio/21-12-2026-b_9a3a905e.mp3',
        },
        {
          label: 'Version 2 · 21. Dezember (Duett / Frauenstimme)',
          url: 'assets/aistudio/21-12-2026-a_d0283c30.mp3',
        },
      ],
      videoLabel: 'Wintersonnenwende-Video für Tag 21',
      videoUrl: 'assets/aistudio/gemini_generated_video_89786d04_054313ba.mp4',
    },
  },
  22: {
    day: 22,
    title: 'Vorbereitungen',
    message: 'Platzhalter-Überraschung für Tag 22: Bald ist Bescherung – noch ein kleines Päckchen vorab.',
    surpriseType: 'gift',
    theme: 'spruce',
  },
  23: {
    day: 23,
    title: 'Morgen Kinder wird’s was geben',
    message: 'Platzhalter-Überraschung für Tag 23: Ein kleines geschmücktes Bäumchen voller Vorfreude.',
    surpriseType: 'minitree',
    theme: 'midnight',
  },
  24: {
    day: 24,
    title: 'Heiligabend — Das große Finale',
    message:
      'Frohe Weihnachten! Begib dich mit Zausel, dem flauschigen Häschen und dem Weihnachtsdrachen auf die magische Reise bis zum großen Heiligabend-Finale!',
    surpriseType: 'gift',
    theme: 'gold',
    finale: {
      title: 'Die Heiligabend-Reise zum großen Finale',
      intro:
        'Steuere mit Maus, Finger oder Pfeiltasten durch den Winterwald zu Andreas Hütte, fliege auf dem Weihnachtsdrachen über das Lichter-Tal und entzünde das große Heiligabend-Feuerwerk!',
    },
    reward: {
      title: 'Großes Heiligabend-Finale · Türchen 24',
      greeting:
        'Frohe Weihnachten, liebe Andrea! Nach dem Ritt durch den Winterwald, dem Flug auf dem Weihnachtsdrachen über das funkelnde Dorf und einer heißen Tasse Kakao auf dem Weihnachtsmarkt wartet hier das große Finale mit Weihnachtsgeschichte, Heiligabend-Lied und Video ganz auf dich!',
      audioTracks: [
        {
          label: 'Weihnachtsgeschichte · Zausel, Gockelchen & der Weihnachtsdrache',
          url: 'assets/aistudio/24-12-2026-a_1bc7885d.mp3',
        },
        {
          label: 'Heiligabend-Lied · Die große Reise zum Weihnachtsfest',
          url: 'assets/aistudio/24-12-2026-b_67bb3b85.mp3',
        },
      ],
      videoLabel: 'Video-Überraschung für Tag 24',
      videoUrl: 'assets/aistudio/24-12-2026_09474eef.mp4',
    },
  },
};

export function getDoorContent(day: number): DoorContent {
  return (
    doorsContent[day] ?? {
      day,
      title: `Türchen ${day}`,
      message: `Platzhalter-Überraschung für den ${day}. Dezember.`,
      surpriseType: 'gift',
      theme: 'crimson',
    }
  );
}
