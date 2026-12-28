import {
  PendingEffect,
  PendingEffectRegistry,
} from '@civ-clone/core-pending-effect';
import { WorkSharing } from './Rules/SharedWork';
import Busy from './Rules/Busy';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Tile from '@civ-clone/core-world/Tile';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Unit from './Unit';
/** The registries and the turn a job is worked in. */
export interface WorkContext {
  pendingEffects: PendingEffectRegistry;
  ruleRegistry: RuleRegistry;
  turn: Turn;
}
/** How `unit` shares the work of the job that puts it into `BusyRule`, or `null` if it doesn't. */
export declare const workSharing: (
  unit: Unit,
  BusyRule: typeof Busy,
  ruleRegistry: RuleRegistry
) => WorkSharing | null;
/** `tile`, as a job's `at` has it. */
export declare const tileKey: (tile: Tile) => string;
/** Whether `effect` counts its worker's work, and isn't an effect from before work was shared, with only an `endTurn`. */
export declare const countsWork: (effect: PendingEffect) => boolean;
/**
 * The work `unit` brings to a job it's just been given at `tile` (`handler`), and the turn it last worked for it, if it
 *  brings any: what it had done on the same job there, or on whatever it did last where it `keepsWork`. Its old effects
 *  that count work are forgotten either way, so it's only ever brought once.
 */
export declare const bringWork: (
  unit: Unit,
  handler: string,
  tile: Tile,
  { keepsWork }: WorkSharing,
  pendingEffects: PendingEffectRegistry
) => {
  work: number;
  worked: number;
};
/**
 * `unit`, busy with `BusyRule`, does its turn's work on the job `effect` is for, unless it has already worked this turn,
 *  and takes over what others at it have done as `sharing` says. Everyone's `endTurn` is worked out again. Returns
 *  whether the job is done: if so, `finishSharedJob` lets the others go.
 */
export declare const workOn: (
  unit: Unit,
  BusyRule: typeof Busy,
  effect: PendingEffect,
  context: WorkContext
) => boolean;
/**
 * Lets everyone but `unit` go from the job it has just finished, with nothing owed for it, so it's finished once. As
 *  their player's turn starts (`ready`) they are free to take orders. Otherwise they have worked this turn already, and
 *  are free from the next, as `unit` is.
 */
export declare const releaseWorkers: (
  unit: Unit,
  BusyRule: typeof Busy,
  ready: boolean,
  { pendingEffects, ruleRegistry }: WorkContext
) => void;
/** What another worker would do for a job, as `workWithHelp` says it. */
export interface HelpedWork {
  /** The turns the whole job takes the worker that is at it, alone. */
  job: number;
  /** The turns until it's done as things stand. */
  alone: number;
  /** The turns until it's done if the helper joins. */
  helped: number;
}
/**
 * How `helper`, arriving in `arrivesIn` turns, would speed up the job `worker` is at, or `null` if it couldn't: the
 *  worker isn't at a job, or the rules don't have the two share it (`SharedWork`).
 */
export declare const workWithHelp: (
  worker: Unit,
  helper: Unit,
  arrivesIn: number,
  context: WorkContext
) => HelpedWork | null;
