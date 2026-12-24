import Player from '@civ-clone/core-player/Player';
import Rule from '@civ-clone/core-rule/Rule';
import Unit from '../Unit';
export declare class Transferred extends Rule<
  [Unit, Player, Player, (string | null)?],
  void
> {}
export default Transferred;
