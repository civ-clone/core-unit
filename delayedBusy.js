"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.delayedBusy = exports.cancelDelayedBusy = void 0;
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const Moved_1 = require("./Rules/Moved");
// Keep the link out of saved state. Both starting and restoring work build
// the rule here, with the registry that owns this particular effect.
const workByRule = new WeakMap();
const cancelDelayedBusy = (busy, replacement) => {
    var _a;
    const work = workByRule.get(busy);
    if (!work) {
        return;
    }
    workByRule.delete(busy);
    // Rebuilding the same work can give it a new rule. A new order, even
    // one with the same handler and target, has its own effect.
    if (!replacement || ((_a = workByRule.get(replacement)) === null || _a === void 0 ? void 0 : _a.effect) !== work.effect) {
        work.registry.unregister(work.effect);
    }
};
exports.cancelDelayedBusy = cancelDelayedBusy;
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
const delayedBusy = (BusyRule, action, pendingEffect, pendingEffects, ruleRegistry, turn) => {
    const busy = new BusyRule(
    // `>=`, not `===`. The original compared exactly, which means a unit whose
    // completion turn slips past — a turn skipped, or a save loaded on a later
    // turn — stays busy for ever with nothing to say why. `>=` cannot get
    // stuck, and on the turn it is due the two agree.
    new Criterion_1.default(() => workByRule.has(busy) &&
        turn.value() >= Number(pendingEffect.data().endTurn)), new Effect_1.default(() => {
        if (!workByRule.has(busy)) {
            return;
        }
        const performed = typeof action === 'function' ? action() : action;
        const unit = performed.unit();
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
        ruleRegistry.process(Moved_1.default, unit, performed);
    }));
    workByRule.set(busy, { effect: pendingEffect, registry: pendingEffects });
    return busy;
};
exports.delayedBusy = delayedBusy;
exports.default = exports.delayedBusy;
//# sourceMappingURL=delayedBusy.js.map