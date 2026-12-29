import Busy from './Busy';
import Rule from '@civ-clone/core-rule/Rule';
import Unit from '../Unit';
import UnitRegistry from '../UnitRegistry';
/**
 * Work that belongs to the job, for as long as anyone is at it: everyone's work is added together, and whoever stays
 *  has all of it, whichever of them leaves, dies or changes hands. So a job helped for a while is never done later than
 *  one that wasn't. A worker given another job, or the same one on another tile, starts from nothing.
 */
export interface JobsWork {
  keepsWork: false;
  /** Where the other workers on a tile are looked for. */
  units: Pick<UnitRegistry, 'getByTile'>;
}
/**
 * Work that belongs to the worker holding it, which takes it along when it leaves, to whatever job it is given next,
 *  and loses it if it dies.
 */
export interface WorkersWork {
  keepsWork: true;
  /**
   * Whose work so far `unit` takes over as it works, of the `others` at the job, given in the order they were
   *  registered. Each of them is left with none, so a turn's work always counts once.
   */
  takesFrom(unit: Unit, others: Unit[]): Unit[];
  /** Where the other workers on a tile are looked for. */
  units: Pick<UnitRegistry, 'getByTile'>;
}
/** How a player's workers on a tile share the work of a job (`SharedJob`) they are all doing there. */
export type WorkSharing = JobsWork | WorkersWork;
/**
 * How `unit` shares the work of the job that puts it into `BusyRule`. The first answer is used. With no rule answering,
 *  each worker does the whole job itself, and a job finishes, is saved and takes ids exactly as it did before there was
 *  such a rule.
 *
 * Whoever needs to know whether workers work together (a computer player deciding whether to send another) asks
 *  `workSharing` (`sharedWork`), not which rule set is on.
 */
export declare class SharedWork extends Rule<
  [Unit, typeof Busy],
  WorkSharing
> {}
export default SharedWork;
