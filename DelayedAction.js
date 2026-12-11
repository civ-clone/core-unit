"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DelayedAction = void 0;
const Action_1 = require("./Action");
const core_pending_effect_1 = require("@civ-clone/core-pending-effect");
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Turn_1 = require("@civ-clone/core-turn-based-game/Turn");
const Busy_1 = require("./Rules/Busy");
const WorkRate_1 = require("./Rules/WorkRate");
const delayedBusy_1 = require("./delayedBusy");
class DelayedAction extends Action_1.Action {
    constructor(from, to, unit, ruleRegistry = RuleRegistry_1.instance, turn = Turn_1.instance, pendingEffects = core_pending_effect_1.instance) {
        super(from, to, unit, ruleRegistry);
        this._pendingEffects = pendingEffects;
        this._turn = turn;
    }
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
     */
    perform(turns, handler, BusyRule = Busy_1.default) {
        const rate = this.ruleRegistry()
            .process(WorkRate_1.default, this.unit())
            .find((answer) => answer !== undefined), delay = rate !== undefined && rate > 0 && Number.isFinite(rate)
            ? Math.ceil(turns / rate)
            : turns, pendingEffect = new core_pending_effect_1.PendingEffect(handler, this.unit(), {
            endTurn: String(this._turn.value() + delay),
        });
        this._pendingEffects.register(pendingEffect);
        this.unit().setActive(false);
        this.unit().moves().set(0);
        if (delay <= 0) {
            this.unit().setBusy();
            this._pendingEffects.discharge(pendingEffect, this);
            return;
        }
        this.unit().setBusy((0, delayedBusy_1.delayedBusy)(BusyRule, this, pendingEffect, this._pendingEffects, this.ruleRegistry(), this._turn));
    }
}
exports.DelayedAction = DelayedAction;
exports.default = DelayedAction;
//# sourceMappingURL=DelayedAction.js.map