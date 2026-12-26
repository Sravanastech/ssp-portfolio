import type { LookModule } from "../lookModules";
import { rollHeading } from "./rollHeading";
import StripMap from "./StripMap";
import TransitMap from "./TransitMap";

export default {
  HeroStage: TransitMap,
  ProjectArt: StripMap,
  signature: rollHeading,
} satisfies LookModule;
