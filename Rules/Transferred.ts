import Player from '@civ-clone/core-player/Player';
import Rule from '@civ-clone/core-rule/Rule';
import Unit from '../Unit';

// The unit, who has it now, who had it, and the name of its own it had (`Unit#transfer`), which it has lost: `null` if
//  it had none. A rule may give a name back, as one that wasn't its old owner's to give (a great person's).
export class Transferred extends Rule<
  [Unit, Player, Player, (string | null)?],
  void
> {}

export default Transferred;
