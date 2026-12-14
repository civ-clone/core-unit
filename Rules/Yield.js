"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unitYield = exports.applicableYieldRules = exports.Yield = exports.BaseYield = void 0;
const Yields_1 = require("../Yields");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const Rule_1 = require("@civ-clone/core-rule/Rule");
class BaseYield extends Rule_1.default {
}
exports.BaseYield = BaseYield;
class Yield extends Rule_1.default {
}
exports.Yield = Yield;
exports.default = Yield;
// The `Yield` rules `unitYield` makes, each with the unit type and yield type it's for. Its only criteria are
//  `unit instanceof UnitType` and `unitYield instanceof YieldType`, so whether it applies follows from the two
//  prototypes alone (civ-clone/web-renderer#1123).
const typeYields = new WeakMap();
const plans = new WeakMap();
// Whether an object with `prototype` is an instance of `Type`, as `instanceof` would answer for it.
const isInstance = (prototype, Type) => Type.prototype === prototype || Type.prototype.isPrototypeOf(prototype);
const planFor = (rules, unitPrototype, yieldPrototype) => {
    let byUnit = plans.get(rules);
    if (byUnit === undefined) {
        byUnit = new Map();
        plans.set(rules, byUnit);
    }
    let byYield = byUnit.get(unitPrototype);
    if (byYield === undefined) {
        byYield = new Map();
        byUnit.set(unitPrototype, byYield);
    }
    let plan = byYield.get(yieldPrototype);
    if (plan !== undefined) {
        return plan;
    }
    const planned = [], check = [];
    rules.forEach((rule) => {
        const types = typeYields.get(rule);
        if (types === undefined) {
            planned.push(rule);
            check.push(true);
            return;
        }
        const [UnitType, YieldType] = types;
        if (isInstance(unitPrototype, UnitType) &&
            isInstance(yieldPrototype, YieldType)) {
            planned.push(rule);
            check.push(false);
        }
    });
    plan = [planned, check.includes(true) ? check : null];
    byYield.set(yieldPrototype, plan);
    return plan;
};
/**
 * The `Yield` rules among `rules` that apply to `unit` and `unitYield`, in order. This is
 *  `rules.filter((rule) => rule.validate(unit, unitYield))`, except that a rule `unitYield` made is matched by the two
 *  prototypes once, not by its criteria on every call (civ-clone/web-renderer#1123). A Civ2 game asks for units'
 *  attack and defence so often that walking one such rule per unit type on each call was a third of its time.
 *
 * `rules` is the registry's answer (`ruleRegistry.get(Yield)`), which leaves out a rule that's switched off and is a
 *  new list whenever one is switched. Given another list, a switched-off rule `unitYield` made may be answered too;
 *  `Rule#process` does nothing for it. The answer may be shared between calls: don't change it.
 */
const applicableYieldRules = (rules, unit, unitYield) => {
    const [planned, check] = planFor(rules, Object.getPrototypeOf(unit), Object.getPrototypeOf(unitYield));
    // Nothing to check: the planned list itself is the answer, shared between calls, so it's `readonly`.
    if (check === null) {
        return planned;
    }
    return planned.filter((rule, index) => !check[index] || rule.validate(unit, unitYield));
};
exports.applicableYieldRules = applicableYieldRules;
const typeYield = (rule, UnitType, YieldType) => {
    typeYields.set(rule, [UnitType, YieldType]);
    return rule;
};
const unitYield = (UnitType, attack = 1, defence = 1, movement = 1, visibility = 1) => [
    ...[
        [Yields_1.Attack, attack],
        [Yields_1.Defence, defence],
        [Yields_1.Movement, movement],
        [Yields_1.Visibility, visibility],
    ].flatMap(([YieldType, value]) => [
        typeYield(new Yield(new Criterion_1.default((unit) => unit instanceof UnitType), new Criterion_1.default((unit, unitYield) => unitYield instanceof YieldType), new Effect_1.default((unit, unitYield) => unitYield.set(value))), UnitType, YieldType),
        new BaseYield(new Criterion_1.default((BaseUnitType) => BaseUnitType === UnitType), new Criterion_1.default((BaseUnitType, unitYield) => unitYield instanceof YieldType), new Effect_1.default((BaseUnitType, unitYield) => unitYield.set(value))),
    ]),
];
exports.unitYield = unitYield;
//# sourceMappingURL=Yield.js.map