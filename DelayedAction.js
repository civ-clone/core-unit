"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DelayedAction = void 0;
const Action_1 = require("./Action");
const core_pending_effect_1 = require("@civ-clone/core-pending-effect");
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Turn_1 = require("@civ-clone/core-turn-based-game/Turn");
const Busy_1 = require("./Rules/Busy");
const workRate_1 = require("./workRate");
const sharedWork_1 = require("./sharedWork");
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
     *
     * Where the rules have workers share this job's work (`SharedWork`), it is
     * done in the turn everyone's work together comes to what is needed instead:
     * see `sharedWork`.
     */
    perform(turns, handler, BusyRule = Busy_1.default) {
        const sharing = (0, sharedWork_1.workSharing)(this.unit(), BusyRule, this.ruleRegistry());
        if (sharing) {
            this.performShared(turns, handler, BusyRule, sharing);
            return;
        }
        const rate = (0, workRate_1.answeredWorkRate)(this.unit(), this.ruleRegistry()), delay = rate !== undefined ? Math.ceil(turns / rate) : turns, pendingEffect = new core_pending_effect_1.PendingEffect(handler, this.unit(), {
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
    /**
     * `perform` for a job whose work is shared. `turns` is what is left once
     * this turn's work is done, so the job needs that and a turn's work of this
     * unit's.
     */
    performShared(turns, handler, BusyRule, sharing) {
        const unit = this.unit(), context = {
            pendingEffects: this._pendingEffects,
            ruleRegistry: this.ruleRegistry(),
            turn: this._turn,
        }, now = this._turn.value(), tile = unit.tile(), { work, worked } = (0, sharedWork_1.bringWork)(unit, handler, tile, sharing, this._pendingEffects), pendingEffect = new core_pending_effect_1.PendingEffect(handler, unit, {
            // Worked out by `workOn`, below.
            endTurn: String(now),
            work: String(work),
            cost: String(turns + (0, workRate_1.workRate)(unit, this.ruleRegistry())),
            worked: String(Math.max(worked, now - 1)),
            at: (0, sharedWork_1.tileKey)(tile),
        });
        this._pendingEffects.register(pendingEffect);
        unit.setActive(false);
        unit.moves().set(0);
        unit.setBusy((0, delayedBusy_1.delayedBusy)(BusyRule, this, pendingEffect, this._pendingEffects, this.ruleRegistry(), this._turn));
        if ((0, sharedWork_1.workOn)(unit, BusyRule, pendingEffect, context)) {
            (0, sharedWork_1.releaseWorkers)(unit, BusyRule, false, context);
            unit.setBusy();
            this._pendingEffects.discharge(pendingEffect, this);
        }
    }
}
exports.DelayedAction = DelayedAction;
exports.default = DelayedAction;
//# sourceMappingURL=DelayedAction.js.map