"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canEnterCriterion = exports.canEnter = exports.CanEnter = void 0;
const RuleRegistry_1 = require("@civ-clone/core-rule/RuleRegistry");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Rule_1 = require("@civ-clone/core-rule/Rule");
/**
 * Whether `unit` may enter `to`, stepping on from `from` (`[unit, to, from]`, as `Action` rules are given them). Every
 * one of these rules whose criteria match must answer `true`: one `false` keeps the unit out, and with none registered
 * any square may be entered. Only `to` is judged, so a unit already on a square it may not enter can still leave it.
 *
 * A ruleset doesn't need one. It's for a square no unit may stand on whatever the ruleset says, such as a natural wonder
 * an add-on puts on the map: `new CanEnter(new Criterion(onWonder), new Effect(() => false))`. Every action that puts a
 * unit on `to` asks it (`canEnterCriterion`), and so do path finders, for every square of a route.
 *
 * `false` keeps the unit out: the opposite of core-world-path's `Impassable`, where `true` does. Register `CanEnter`
 * itself, not a subclass: registering a subclass's rule doesn't clear the registry's cached list of `CanEnter` rules,
 * so once that list has been asked for, the subclass's rule would never be.
 */
class CanEnter extends Rule_1.default {
}
exports.CanEnter = CanEnter;
exports.default = CanEnter;
/**
 * Whether every `CanEnter` rule whose criteria match lets `unit` enter `to` from `from`. `true` with none registered,
 * which costs one lookup of the registry's own cached list. `from` given as `undefined` is the unit's own square.
 */
const canEnter = (unit, to, from = unit.tile(), ruleRegistry = RuleRegistry_1.instance) => {
    const rules = ruleRegistry.get(CanEnter);
    for (let index = 0; index < rules.length; index++) {
        const rule = rules[index];
        if (rule.validate(unit, to, from) &&
            rule.process(unit, to, from) === false) {
            return false;
        }
    }
    return true;
};
exports.canEnter = canEnter;
/**
 * `canEnter` as a `Criterion`, for the criteria of an `Action` rule whose action puts the unit on `to`: a move, a
 * landing, boarding or leaving a transport, taking a city, a drop from the air. The rules are looked up each time it's
 * asked, not when it's made, so one registered later (by an add-on that loads after the ruleset) still counts.
 */
const canEnterCriterion = (ruleRegistry = RuleRegistry_1.instance) => new Criterion_1.default((unit, to, from = unit.tile()) => (0, exports.canEnter)(unit, to, from, ruleRegistry));
exports.canEnterCriterion = canEnterCriterion;
//# sourceMappingURL=CanEnter.js.map