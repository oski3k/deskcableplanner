import type { Certainty, Dim, Source } from '../types';

const d = (v: number, c: Certainty, src: string, pl?: string, en?: string): Dim => ({ v, c, src, ...(pl ? { note: { pl, en: en ?? pl } } : {}) });

export const sources: Record<string, Source> = {
  'mb-generator': { id: 'mb-generator', title: 'Original Octagon Plate Generator', url: 'https://multibuild.io/tools/octagon-plate-generator-pro', author: 'MultiBuild', licence: 'MultiBuild License' },
  'mb-docs': { id: 'mb-docs', title: 'Core Parts Documentation', url: 'https://docs.multibuild.io/beginner-section/core-parts-documentation', author: 'MultiBuild', licence: 'MultiBuild License' },
  'mb-mounting': { id: 'mb-mounting', title: 'Plate mounting', url: 'https://multibuild.io/knowledge-hub/plate-mounting-1007', author: 'MultiBuild', licence: 'MultiBuild License' },
  'mb-roadmap': { id: 'mb-roadmap', title: 'Roadmap', url: 'https://multibuild.io/knowledge-hub/roadmap-1012', author: 'MultiBuild', licence: 'MultiBuild License' },
  'mb-parametric': { id: 'mb-parametric', title: 'multiboard-parametric-stacked', url: 'https://github.com/asciipip/multiboard-parametric-stacked', author: 'asciipip', licence: 'brak pliku licencji / no licence file' },
  'uw-code': { id: 'uw-code', title: 'Underware 2.0 (QuackWorks)', url: 'https://github.com/AndyLevesque/QuackWorks', author: 'Hands on Katie, BlackjackDuck', licence: 'CC BY-NC-SA 4.0' },
  'uw-docs': { id: 'uw-docs', title: 'Underware 2.0 User Documentation', url: 'https://docs.superhuman.com/@andylevesque/underware/underware-2-0-user-documentation-1', author: 'Hands on Katie, BlackjackDuck', licence: 'CC BY-NC-SA 4.0' },
  own: { id: 'own', title: 'GridRoute', url: '', author: '', licence: '' },
};

/** Każdy wymiar ma źródło i pewność. Zmierzysz element? Zmień wartość i ustaw 'measured'. */
export const D = {
  pitch: d(25, 'documented', 'mb-docs'),
  tooth: d(8, 'documented', 'mb-generator', 'Generator pokazuje 108 mm dla 4 pól. Geometria z mb-parametric daje 7,32 mm; przyjęto większą wartość.', 'The generator shows 108 mm for 4 cells. mb-parametric geometry gives 7.32 mm; the larger value is used.'),
  plateThickness: d(6.4, 'documented', 'mb-parametric', 'Źródło pośrednie: autor odczytał wymiar z oficjalnych plików do remiksów.', 'Indirect: read by the author from the official remixing files.'),
  plateMaxCells: d(12, 'assumed', 'mb-generator', 'Filtr biblioteki kończy się na 12 polach. Limitu generatora nie sprawdzono.', 'The library filter ends at 12 cells. The generator limit was not checked.'),
  plateMassPerCell: d(1.26, 'documented', 'mb-docs', '80,55 g dla płytki 8×8.', '80.55 g for an 8×8 plate.'),
  screwsPerPlate: d(4, 'documented', 'mb-mounting', 'Opis dotyczy nowych płytek; dokumentacja Underware podaje tyle samo dla starych.', 'Written for the new plates; the Underware docs give the same for the original ones.'),
  screwLength: d(15, 'documented', 'mb-mounting'),
  screwSeat: d(3, 'assumed', 'own', 'Ile długości wkręta zostaje w płytce.', 'How much of the screw stays inside the plate.'),
  outerExtra: d(0.034, 'documented', 'uw-code', 'Kanał ma nominalnie 25,034 mm, więc dwa sąsiednie stykają się ściankami.', 'A channel is nominally 25.034 mm wide, so two neighbours touch.'),
  innerLoss: d(6, 'documented', 'uw-code', 'Wnętrze przy dnie ma 19 mm na szerokość 1.', 'The inside is 19 mm wide at the floor for width 1.'),
  innerTopWidth: d(21.034, 'documented', 'uw-code'),
  innerArea12: d(230.9, 'documented', 'uw-code', 'Policzone z profilu dla wysokości 12 mm.', 'Computed from the profile at 12 mm height.'),
  floor: d(3.5, 'documented', 'uw-code'),
  ceiling: d(2, 'documented', 'uw-code'),
  baseHeight: d(9.63, 'documented', 'uw-code'),
  lidHeight12: d(10.968, 'documented', 'uw-code', 'Dla wysokości wewnętrznej 12 mm.', 'For 12 mm internal height.'),
  baseArea: d(107.1, 'documented', 'uw-code'),
  lidArea12: d(72.9, 'documented', 'uw-code'),
  lidAreaPerMm: d(4, 'documented', 'uw-code'),
  arm: d(1, 'documented', 'uw-code', 'Ramiona T i X mają jedno pole.', 'T and X arms are one cell long.'),
  cutWidth: d(12, 'documented', 'uw-code'),
  standoff: d(3, 'documented', 'uw-code', 'Odstęp kanału od płytki na snapie.', 'Gap between the channel and the plate on the snap.'),
  snapMass: d(2.6, 'assumed', 'own', 'Szacunek z obrysu.', 'Estimated from the outline.'),
  snapSpacing: d(3, 'assumed', 'own', 'Najwyżej 3 pola między snapami. Źródła nie podają zalecenia.', 'At most 3 cells between snaps. The sources give no recommendation.'),
  holderBack: d(3.59, 'documented', 'uw-code'),
  density: d(1.24, 'assumed', 'own', 'PLA, g/cm³.', 'PLA, g/cm³.'),
  solidity: d(0.92, 'assumed', 'own', 'Cienkie ścianki drukują się prawie pełne.', 'Thin walls print almost solid.'),
  heights: [12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72],
} as const satisfies Record<string, Dim | readonly number[]>;
