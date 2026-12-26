import type { LookModule } from "../lookModules";
import BoxArt from "./BoxArt";
import BoxWall from "./BoxWall";
import { labelPress } from "./labelPress";

export default {
  HeroStage: BoxWall,
  ProjectArt: BoxArt,
  signature: labelPress,
} satisfies LookModule;
