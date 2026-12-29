import { Action, IAction } from './Action';
import { PendingEffectRegistry } from '@civ-clone/core-pending-effect';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Busy from './Rules/Busy';
import Tile from '@civ-clone/core-world/Tile';
import Unit from './Unit';
export interface IDelayedAction extends IAction {
  perform(turns: number, handler: string, BusyRule?: typeof Busy): void;
}
export declare class DelayedAction extends Action implements IDelayedAction {
  private _pendingEffects;
  private _turn;
  constructor(
    from: Tile,
    to: Tile,
    unit: Unit,
    ruleRegistry?: RuleRegistry,
    turn?: Turn,
    pendingEffects?: PendingEffectRegistry
  );
  /**
   * Start work that finishes in `turns` turns.
   *
   * **`handler` is an identifier, where it used to be a callback.** That is the
   * whole change, and it is why a unit part-way through building a road can be
   * saved at all: a callback is a closure, and `Unit._busy` — the only field in
   * the engine that holds a `Rule` — is what `core-save-game` refused to encode.
   *
   * What is recorded instead is a `PendingEffect`: the debt this unit owes,
   * naming the handler that discharges it and carrying the turn it comes due.
   * The `Busy` rule is derived from that rather than from a closure, so it can
   * be derived again after a load — see `registerDelayedAction`, which pairs
   * the handler with the factory that rebuilds it.
   *
   * `turns` is the work at a rate of 1. The first `WorkRate` answer (that
   * isn't `undefined`) for the unit, a rate `r` above 0, makes it
   * `ceil(turns / r)` turns: at 2,
   * 5 turns' work takes 3, as a team that does twice the work a turn finishes
   * in the first turn its work reaches what is needed. With no answer, `turns`
   * is used as given.
   *
   * Work that comes to 0 turns is finished there and then, on the turn it is
   * ordered, as Civilization II finishes an Engineer's road on flat land
   * (`unit_do_terrain_work`, civ-clone/web-renderer#1892): its effect is
   * discharged now and the unit is left with no `Busy` rule and no moves, so
   * it is free again at the start of its next turn. `Moved` is not processed
   * here: the action that calls this processes it, once, after `perform`.
   * So does an action that passes 0 because no `MovementCost` rule answers
   * (`moveCost || 0`), and an action that writes to its pending effect after
   * `perform` (Pillage's target) finds it already discharged: neither happens
   * in the rule sets today, where only Civilization II's Engineers' jobs come
   * to 0.
   *
   * Where the rules have workers share this job's work (`SharedWork`), it is
   * done in the turn everyone's work together comes to what is needed instead:
   * see `sharedWork`.
   */
  perform(turns: number, handler: string, BusyRule?: typeof Busy): void;
  /**
   * `perform` for a job whose work is shared. `turns` is what is left once
   * this turn's work is done, so the job needs that and a turn's work of this
   * unit's.
   */
  private performShared;
}
export default DelayedAction;
