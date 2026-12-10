import CanEnter, { canEnter, canEnterCriterion } from '../Rules/CanEnter';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Generator from '@civ-clone/core-world-generator/Generator';
import Player from '@civ-clone/core-player/Player';
import RuleRegistry from '@civ-clone/core-rule/RuleRegistry';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '../Unit';
import World from '@civ-clone/core-world/World';
import { expect } from 'chai';

describe('CanEnter', (): void => {
  const world = new World(new Generator(3, 1)),
    from = new Tile(0, 0, new Terrain(), world),
    to = new Tile(1, 0, new Terrain(), world),
    elsewhere = new Tile(2, 0, new Terrain(), world);

  it('lets a unit enter anywhere when no rule is registered', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), from, ruleRegistry);

    expect(canEnter(unit, to, from, ruleRegistry)).to.true;
  });

  it('keeps a unit out when one matching rule says no, whatever the others say', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), from, ruleRegistry);

    ruleRegistry.register(
      new CanEnter(new Effect((): boolean => true)),
      new CanEnter(
        new Criterion((unit: Unit, target: Tile): boolean => target === to),
        new Effect((): boolean => false)
      ),
      new CanEnter(new Effect((): boolean => true))
    );

    expect(canEnter(unit, to, from, ruleRegistry)).to.false;
    expect(canEnter(unit, elsewhere, from, ruleRegistry)).to.true;
  });

  it('is given the unit, the square entered and the square left, in that order', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), from, ruleRegistry),
      seen: [Unit, Tile, Tile][] = [];

    ruleRegistry.register(
      new CanEnter(
        new Effect((unit: Unit, to: Tile, from: Tile): boolean => {
          seen.push([unit, to, from]);

          return true;
        })
      )
    );

    canEnter(unit, to, elsewhere, ruleRegistry);
    // `from` defaults to the unit's own square.
    canEnter(unit, to, undefined, ruleRegistry);

    expect(seen).to.eql([
      [unit, to, elsewhere],
      [unit, to, from],
    ]);
  });

  it('judges only the square entered, so a unit on a square it may not enter can still leave it', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), to, ruleRegistry);

    ruleRegistry.register(
      new CanEnter(
        new Criterion((unit: Unit, target: Tile): boolean => target === to),
        new Effect((): boolean => false)
      )
    );

    expect(canEnter(unit, from, to, ruleRegistry)).to.true;
  });

  it('ignores a rule that is switched off', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), from, ruleRegistry),
      rule = new CanEnter(new Effect((): boolean => false));

    ruleRegistry.register(rule);
    rule.disable();

    expect(canEnter(unit, to, from, ruleRegistry)).to.true;
  });

  it('looks the rules up when asked, so a rule registered after the criterion is made still counts', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), from, ruleRegistry),
      criterion = canEnterCriterion(ruleRegistry);

    expect(criterion.validate(unit, to, from)).to.true;

    ruleRegistry.register(new CanEnter(new Effect((): boolean => false)));

    expect(criterion.validate(unit, to, from)).to.false;
    // `from` defaults to the unit's own square, as an `Action` rule's does.
    expect(criterion.validate(unit, to)).to.false;
  });
});
