import { Attack, Defence } from '../Yields';
import {
  BaseYield,
  Yield as YieldRule,
  applicableYieldRules,
  baseYield,
  unitYield,
} from '../Rules/Yield';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import RuleRegistry from '@civ-clone/core-rule/RuleRegistry';
import Unit from '../Unit';
import YieldValue from '@civ-clone/core-yield/Yield';
import { expect } from 'chai';

// Units that only need a prototype and a rule registry, which is all `yield` asks of one.
const unitOf = <T extends typeof Unit>(Type: T, ruleRegistry: RuleRegistry) =>
  Object.assign(Object.create(Type.prototype), {
    _ruleRegistry: ruleRegistry,
  }) as InstanceType<T>;

class Warrior extends Unit {}
class Veteran extends Warrior {}
class Archer extends Unit {}

// What the rules among `rules` that apply give, by checking each one's criteria as `Unit#yield` did before #1123.
const byCriteria = (rules: YieldRule[], unit: Unit, unitYield: YieldValue) =>
  rules.filter((rule) => rule.validate(unit, unitYield));

describe('applicableYieldRules (civ-clone/web-renderer#1123)', (): void => {
  it('should answer the rules whose criteria pass, in order, for each unit type and yield', (): void => {
    const ruleRegistry = new RuleRegistry(),
      // Any other rule keeps its place among them, and is still checked on every call.
      halved = new YieldRule(
        new Criterion(
          (unit: Unit, unitYield: YieldValue) =>
            unitYield instanceof Attack && (unit as any).halved === true
        ),
        new Effect((unit: Unit, unitYield: YieldValue) =>
          unitYield.set(unitYield.value() / 2)
        )
      );

    ruleRegistry.register(
      ...unitYield(Warrior, 1, 1),
      halved,
      ...unitYield(Veteran, 4, 2),
      ...unitYield(Archer, 3, 2)
    );

    const rules = ruleRegistry.get(YieldRule);

    [Warrior, Veteran, Archer].forEach((Type) => {
      const unit = unitOf(Type, ruleRegistry);

      [false, true, false].forEach((isHalved) => {
        (unit as any).halved = isHalved;

        [new Attack(), new Defence()].forEach((value) =>
          expect(applicableYieldRules(rules, unit, value)).to.deep.equal(
            byCriteria(rules, unit, value)
          )
        );
      });
    });
  });

  it('should give a unit the same yields as checking every rule, the later of two types winning', (): void => {
    const ruleRegistry = new RuleRegistry();

    ruleRegistry.register(...unitYield(Veteran, 4, 2), ...unitYield(Warrior));

    // `Warrior`'s rules come after `Veteran`'s, and apply to a `Veteran` too, so they set its attack last.
    expect(unitOf(Veteran, ruleRegistry).attack().value()).to.equal(1);
    expect(unitOf(Warrior, ruleRegistry).defence().value()).to.equal(1);
  });

  it('should check no unit type rule’s criteria, only the others', (): void => {
    const ruleRegistry = new RuleRegistry(),
      typeRules = [...unitYield(Warrior, 2, 2), ...unitYield(Archer, 3, 2)],
      other = new YieldRule(new Criterion(() => false)),
      checked: unknown[] = [];

    ruleRegistry.register(...typeRules, other);

    ruleRegistry.get(YieldRule).forEach((rule) => {
      const validate = rule.validate.bind(rule);

      rule.validate = (...args) => {
        checked.push(rule);

        return validate(...args);
      };
    });

    const warrior = unitOf(Warrior, ruleRegistry);

    expect(warrior.attack().value()).to.equal(2);
    expect(warrior.defence().value()).to.equal(2);
    expect(checked).to.deep.equal([other, other]);
  });

  it('should match a yield subclass, and a unit whose prototype changes, as its criteria would', (): void => {
    class Charge extends Attack {}

    const ruleRegistry = new RuleRegistry();

    ruleRegistry.register(
      ...unitYield(Warrior, 2, 2),
      ...unitYield(Archer, 3, 1)
    );

    const unit = unitOf(Warrior, ruleRegistry),
      [charge] = unit.yield(new Charge());

    expect(charge.value()).to.equal(2);

    Object.setPrototypeOf(unit, Archer.prototype);

    expect(unit.attack().value()).to.equal(3);
    expect(unit.defence().value()).to.equal(1);
  });

  it('should follow rules added, removed or switched off since it last answered', (): void => {
    const ruleRegistry = new RuleRegistry(),
      warrior = unitOf(Warrior, ruleRegistry),
      strong = unitYield(Warrior, 6, 6);

    ruleRegistry.register(...unitYield(Warrior, 2, 2));

    expect(warrior.attack().value()).to.equal(2);

    ruleRegistry.register(...strong);

    expect(warrior.attack().value()).to.equal(6);

    strong.forEach((rule) => rule.disable());

    expect(warrior.attack().value()).to.equal(2);

    strong.forEach((rule) => rule.enable());

    expect(warrior.attack().value()).to.equal(6);

    ruleRegistry.unregister(...strong);

    expect(warrior.attack().value()).to.equal(2);
  });
});

describe('baseYield (civ-clone/web-renderer#2044)', (): void => {
  // The value every registered rule gives, as `RuleRegistry#process` walks them.
  const byProcess = (
    ruleRegistry: RuleRegistry,
    Type: typeof Unit,
    value: YieldValue
  ) => {
    ruleRegistry.process(BaseYield, Type, value);

    return value.values();
  };

  it('should give what processing every rule gives, for each unit type and yield, with rules of any other kind among them', (): void => {
    const ruleRegistry = new RuleRegistry();

    let on = true;

    ruleRegistry.register(
      ...unitYield(Warrior, 1, 1),
      new BaseYield(
        new Criterion(
          (Type: typeof Unit, value: YieldValue) =>
            on && Type !== Archer && value instanceof Attack
        ),
        new Effect((Type: typeof Unit, value: YieldValue) =>
          value.set(value.value() + 5)
        )
      ),
      ...unitYield(Archer, 3, 2)
    );

    [true, false, true].forEach((state) => {
      on = state;

      // `Veteran` has no rules of its own: a base value is its exact type's, not the one it extends.
      [Warrior, Veteran, Archer].forEach((Type) =>
        [Attack, Defence].forEach((YieldType) =>
          expect(
            baseYield(ruleRegistry, Type, new YieldType()).values()
          ).to.deep.equal(byProcess(ruleRegistry, Type, new YieldType()))
        )
      );
    });

    expect(baseYield(ruleRegistry, Archer, new Attack()).value()).to.equal(3);
    expect(baseYield(ruleRegistry, Veteran, new Defence()).value()).to.equal(0);
  });

  it('should follow rules being added, switched off and on, and removed', (): void => {
    const ruleRegistry = new RuleRegistry(),
      rules = unitYield(Warrior, 2, 1),
      attack = (): number =>
        baseYield(ruleRegistry, Warrior, new Attack()).value(),
      [base] = rules.filter(
        (rule) =>
          rule instanceof BaseYield && rule.validate(Warrior, new Attack())
      ) as BaseYield[];

    expect(attack()).to.equal(0);

    ruleRegistry.register(...rules);
    expect(attack()).to.equal(2);

    base.disable();
    expect(attack()).to.equal(0);

    base.enable();
    expect(attack()).to.equal(2);

    ruleRegistry.unregister(base);
    expect(attack()).to.equal(0);
  });
});
