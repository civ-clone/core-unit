import {
  PendingEffect,
  PendingEffectRegistry,
} from '@civ-clone/core-pending-effect';
import { Action } from './Action';
import Busy from './Rules/Busy';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Moved from './Rules/Moved';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Unit from './Unit';

// Keep the link out of saved state. Both starting and restoring work build
// the rule here, with the registry that owns this particular effect.
const workByRule = new WeakMap<
  Busy,
  { effect: PendingEffect; registry: PendingEffectRegistry }
>();

export const cancelDelayedBusy = (
  busy: Busy,
  replacement: Busy | null
): void => {
  const work = workByRule.get(busy);

  if (!work) {
    return;
  }

  workByRule.delete(busy);

  // Rebuilding the same work can give it a new rule. A new order, even
  // one with the same handler and target, has its own effect.
  if (!replacement || workByRule.get(replacement)?.effect !== work.effect) {
    work.registry.unregister(work.effect);
  }
};

/**
 * The `Busy` rule for a delayed action, built from its `PendingEffect`.
 *
 * One function, used from two places, which is the point: `perform` calls it
 * when the action starts and `BusyRegistry` calls it when a save is loaded. If
 * the two built the rule separately they would drift, and the drift would only
 * show up in a loaded game.
 *
 * Everything the rule needs now comes from arguments rather than a closure:
 * the completion turn from the effect's data, the completion behaviour from the
 * handler the effect names, and the action from the caller. That is what makes
 * it reconstructible at all.
 *
 * `action` may be a function that builds the action, called only when the work
 * finishes. A load has no performed action to hand over and has to build one,
 * and an `Action` is an entity: constructing it during the load takes the next
 * id from a counter `hydrate` has just restored, so saving the loaded game
 * again wrote a different file (civ-clone/web-renderer#245).
 */
export const delayedBusy = (
  BusyRule: typeof Busy,
  action: Action | (() => Action),
  pendingEffect: PendingEffect,
  pendingEffects: PendingEffectRegistry,
  ruleRegistry: RuleRegistry,
  turn: Turn
): Busy => {
  const busy = new BusyRule(
    // `>=`, not `===`. The original compared exactly, which means a unit whose
    // completion turn slips past — a turn skipped, or a save loaded on a later
    // turn — stays busy for ever with nothing to say why. `>=` cannot get
    // stuck, and on the turn it is due the two agree.
    new Criterion(
      (): boolean =>
        workByRule.has(busy) &&
        turn.value() >= Number(pendingEffect.data().endTurn)
    ),
    new Effect((): void => {
      if (!workByRule.has(busy)) {
        return;
      }

      const performed: Action =
        typeof action === 'function' ? action() : action;
      const unit: Unit = performed.unit();

      unit.setActive();
      // Clearing the rule on completion must leave the effect for discharge.
      workByRule.delete(busy);
      unit.setBusy();

      // Discharging runs the handler the effect names, which is where the
      // completion behaviour now lives — `new Irrigation(unit.tile())` and so
      // on. It used to be a closure passed to `perform`, which is exactly why
      // a part-built road could not be saved.
      //
      // With the action, so completion writes to the registries it was
      // constructed with — see `registerDelayedAction`'s `complete`.
      pendingEffects.discharge(pendingEffect, performed);

      ruleRegistry.process(Moved, unit, performed);
    })
  );

  workByRule.set(busy, { effect: pendingEffect, registry: pendingEffects });

  return busy;
};

export default delayedBusy;
