import { Attack, Defence, Movement, Visibility } from '../Yields';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Rule from '@civ-clone/core-rule/Rule';
import Unit from '../Unit';
import YieldValue from '@civ-clone/core-yield/Yield';

type BaseYieldArgs = [typeof Unit, YieldValue];

export class BaseYield extends Rule<BaseYieldArgs, void> {}

type YieldArgs = [Unit, YieldValue];

export class Yield extends Rule<YieldArgs, void> {}

export default Yield;

// The `Yield` rules `unitYield` makes, each with the unit type and yield type it's for. Its only criteria are
//  `unit instanceof UnitType` and `unitYield instanceof YieldType`, so whether it applies follows from the two
//  prototypes alone (civ-clone/web-renderer#1123).
const typeYields = new WeakMap<Yield, [typeof Unit, typeof YieldValue]>();

// For each list of rules the registry answers (a new list whenever a rule is added, removed or switched), and each
//  unit prototype and yield prototype asked about: the rules that may apply, in order, and whether each still needs
//  its criteria checked (`false` for one of `typeYields`, known to apply), or `null` when none does.
type Plan = [Yield[], boolean[] | null];

const plans = new WeakMap<readonly Yield[], Map<object, Map<object, Plan>>>();

// Whether an object with `prototype` is an instance of `Type`, as `instanceof` would answer for it.
const isInstance = (prototype: object, Type: Function): boolean =>
  Type.prototype === prototype || Type.prototype.isPrototypeOf(prototype);

const planFor = (
  rules: readonly Yield[],
  unitPrototype: object,
  yieldPrototype: object
): Plan => {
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

  const planned: Yield[] = [],
    check: boolean[] = [];

  rules.forEach((rule: Yield): void => {
    const types = typeYields.get(rule);

    if (types === undefined) {
      planned.push(rule);
      check.push(true);

      return;
    }

    const [UnitType, YieldType] = types;

    if (
      isInstance(unitPrototype, UnitType) &&
      isInstance(yieldPrototype, YieldType)
    ) {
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
export const applicableYieldRules = (
  rules: readonly Yield[],
  unit: Unit,
  unitYield: YieldValue
): readonly Yield[] => {
  const [planned, check] = planFor(
    rules,
    Object.getPrototypeOf(unit),
    Object.getPrototypeOf(unitYield)
  );

  // Nothing to check: the planned list itself is the answer, shared between calls, so it's `readonly`.
  if (check === null) {
    return planned;
  }

  return planned.filter(
    (rule: Yield, index: number): boolean =>
      !check[index] || rule.validate(unit, unitYield)
  );
};

const typeYield = (
  rule: Yield,
  UnitType: typeof Unit,
  YieldType: typeof YieldValue
): Yield => {
  typeYields.set(rule, [UnitType, YieldType]);

  return rule;
};

export const unitYield = (
  UnitType: typeof Unit,
  attack: number = 1,
  defence: number = 1,
  movement: number = 1,
  visibility: number = 1
): (Yield | BaseYield)[] => [
  ...(
    [
      [Attack, attack],
      [Defence, defence],
      [Movement, movement],
      [Visibility, visibility],
    ] as [typeof YieldValue, number][]
  ).flatMap(
    ([YieldType, value]: [typeof YieldValue, number]): (
      | Yield
      | BaseYield
    )[] => [
      typeYield(
        new Yield(
          new Criterion((unit: Unit): boolean => unit instanceof UnitType),
          new Criterion(
            (unit: Unit, unitYield: YieldValue): boolean =>
              unitYield instanceof YieldType
          ),
          new Effect((unit: Unit, unitYield: YieldValue): void =>
            unitYield.set(value)
          )
        ),
        UnitType,
        YieldType
      ),
      new BaseYield(
        new Criterion(
          (BaseUnitType: typeof Unit): boolean => BaseUnitType === UnitType
        ),
        new Criterion(
          (BaseUnitType: typeof Unit, unitYield: YieldValue): boolean =>
            unitYield instanceof YieldType
        ),
        new Effect((BaseUnitType: typeof Unit, unitYield: YieldValue): void =>
          unitYield.set(value)
        )
      ),
    ]
  ),
];
