import { Couch, Gavel, Hourglass, MaskHappy, MoonStars, Scales, Sun, SunHorizon, Bed, DoorOpen, FlagCheckered, Lightning, DiceFive } from '@phosphor-icons/react';

/** Pictogramme de chaque phase (remplace les emojis d'interface, dont le rendu change d'un appareil à l'autre). */
export function PhaseIcon({ phase }: { phase: string }) {
  switch (phase) {
    case 'lobby': return <DiceFive />;
    case 'launch': return <DoorOpen />;
    case 'night': return <MoonStars />;
    case 'dawn': return <SunHorizon />;
    case 'vote': return <Sun />;
    case 'tie': return <Scales />;
    case 'reveal': return <MaskHappy />;
    case 'reaction': return <Lightning />;
    case 'return': return <Bed />;
    case 'over': return <FlagCheckered />;
    default: return <Hourglass />;
  }
}
export { Couch, Gavel };
