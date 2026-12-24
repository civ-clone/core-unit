import { Attack, Defence, Movement, Visibility } from '../Yields';
import { Yield as YieldRule, BaseYield, unitYield } from '../Rules/Yield';
import Action from '../Action';
import Activate from '../Rules/Activate';
import Busy from '../Rules/Busy';
import City from '@civ-clone/core-city/City';
import Created from '../Rules/Created';
import Criterion from '@civ-clone/core-rule/Criterion';
import Destroyed from '../Rules/Destroyed';
import Transferred from '../Rules/Transferred';
import Effect from '@civ-clone/core-rule/Effect';
import Generator from '@civ-clone/core-world-generator/Generator';
import Player from '@civ-clone/core-player/Player';
import RuleRegistry from '@civ-clone/core-rule/RuleRegistry';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Tileset from '@civ-clone/core-world/Tileset';
import Unit from '../Unit';
import VisibilityRule from '../Rules/Visibility';
import World from '@civ-clone/core-world/World';
import Yield from '@civ-clone/core-yield/Yield';
import { unitAction } from '../Rules/Action';
import * as chai from 'chai';
import * as spies from 'chai-spies';

const { expect, use } = chai;

use(spies);

describe('Unit', (): void => {
  const generateTile = () =>
      new Tile(0, 0, new Terrain(), new World(new Generator(1, 1))),
    generateCity = (
      name: string = '',
      player: Player = new Player(),
      tile: Tile = generateTile(),
      world: World | null = null
    ) => {
      if (world === null) {
        tile.getSurroundingArea = () => new Tileset(generateTile());
      }

      return new City(player, tile, name);
    };

  it('should process `Created` `Rule`s when instantiated', (): void => {
    const ruleRegistry = new RuleRegistry(),
      spy = chai.spy();

    ruleRegistry.register(new Created(new Effect(spy)));

    new Unit(null, new Player(), generateTile(), ruleRegistry);

    expect(spy).to.called.once;
  });

  it('should perform an action passed to `action`', (): void => {
    const unit = new Unit(null, new Player(), generateTile()),
      action = new Action(generateTile(), generateTile(), unit);

    action.perform = chai.spy(action.perform);

    unit.action(action);
    expect(action.perform).to.called.once;
  });

  it('should return valid `Action`s', (): void => {
    const ruleRegistry = new RuleRegistry(),
      tile = generateTile(),
      unit = new Unit(null, new Player(), tile, ruleRegistry);

    tile.getNeighbour = () => generateTile();

    ruleRegistry.register(
      ...unitAction(Action, [Unit]),
      ...unitAction(Action, [Unit], new Criterion(() => false))
    );

    const neighbourActions = unit.actionsForNeighbours(generateTile());

    expect(unit.actions().length).to.equal(1);
    expect(unit.actions('n').length).to.equal(1);
    expect(neighbourActions)
      .to.an('object')
      .with.keys('e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w');
    expect(neighbourActions.n.length).to.equal(1);
  });

  it('should process `Activate` `Rule`s when `activate`d', (): void => {
    const ruleRegistry = new RuleRegistry(),
      spy = chai.spy((unit: Unit) => unit.setActive()),
      unit = new Unit(null, new Player(), generateTile(), ruleRegistry);

    ruleRegistry.register(new Activate(new Effect(spy)));

    expect(unit.active()).to.true;

    unit.setActive(false);
    expect(unit.active()).to.false;

    unit.activate();

    expect(spy).to.called.once;
    expect(unit.active()).to.true;
  });

  it('should process `Visibility` `Rule`s when `applyVisibility` is called', (): void => {
    const ruleRegistry = new RuleRegistry(),
      visibilitySpy = chai.spy(() => {}),
      visibilityYieldSpy = chai.spy((unit: Unit, unitYield: Yield): void =>
        unitYield.add(1)
      ),
      tile = generateTile(),
      unit = new Unit(null, new Player(), tile, ruleRegistry);

    tile.getSurroundingArea = () => new Tileset(generateTile());

    ruleRegistry.register(
      new VisibilityRule(new Effect(visibilitySpy)),
      new YieldRule(new Effect(visibilityYieldSpy))
    );

    unit.applyVisibility();

    expect(visibilitySpy).to.called.once;
    expect(visibilityYieldSpy).to.called.once;

    expect(unit.visibility().value()).to.equal(1);
  });

  it('should return expected yields', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), generateTile(), ruleRegistry);

    ruleRegistry.register(...unitYield(Unit, 2, 4, 6, 8));

    expect(unit.attack().value()).to.equal(2);
    expect(unit.defence().value()).to.equal(4);
    expect(unit.movement().value()).to.equal(6);
    expect(unit.visibility().value()).to.equal(8);

    // this should be set to `.movement()` as required on TurnStart or similar
    expect(unit.moves().value()).to.equal(0);

    (
      [
        [new Attack(), 2],
        [new Defence(), 4],
        [new Movement(), 6],
        [new Visibility(), 8],
      ] as [Yield, number][]
    ).forEach(([unitYield, expectedValue]: [Yield, number]): void => {
      ruleRegistry.process(BaseYield, Unit, unitYield);

      expect(unitYield.value()).to.eql(expectedValue);
    });
  });

  it('should be possible to set `Busy`', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), generateTile(), ruleRegistry);

    expect(unit.busy()).to.null;

    unit.setBusy(new Busy());

    expect(unit.busy()).to.instanceof(Busy);
  });

  it('should process `Destroyed` `Rule`s when destroyed', (): void => {
    const ruleRegistry = new RuleRegistry(),
      spy = chai.spy((unit: Unit): void => unit.setDestroyed()),
      unit = new Unit(null, new Player(), generateTile(), ruleRegistry);

    ruleRegistry.register(new Destroyed(new Effect(spy)));

    expect(unit.destroyed()).to.false;

    unit.destroy(new Player());

    expect(spy).to.called.once;
    expect(unit.destroyed()).to.true;
  });

  it('should change hands, and process `Transferred` `Rule`s, when transferred', (): void => {
    const ruleRegistry = new RuleRegistry(),
      spy = chai.spy(),
      original = new Player(),
      recipient = new Player(),
      city = generateCity('', recipient),
      unit = new Unit(null, original, generateTile(), ruleRegistry);

    ruleRegistry.register(new Transferred(new Effect(spy)));

    unit.transfer(recipient, city);

    expect(unit.player()).to.equal(recipient);
    expect(unit.city()).to.equal(city);
    expect(spy).to.called.once.with(unit, recipient, original);

    unit.transfer(original);

    expect(unit.player()).to.equal(original);
    expect(unit.city()).to.null;

    // A home that isn't the new owner's isn't kept.
    unit.transfer(original, city);

    expect(unit.player()).to.equal(original);
    expect(unit.city()).to.null;
  });

  it('should be possible to set the home `City`, or none', (): void => {
    const player = new Player(),
      home = generateCity('', player),
      newHome = generateCity('', player),
      theirs = generateCity(),
      unit = new Unit(home, player, generateTile());

    unit.setCity(newHome);

    expect(unit.city()).to.equal(newHome);

    // Another player's city isn't a home for it.
    unit.setCity(theirs);

    expect(unit.city()).to.equal(newHome);

    unit.setCity(null);

    expect(unit.city()).to.null;

    unit.setCity(home);

    expect(unit.city()).to.equal(home);
  });

  it('should be possible to construct from the `Buildable` method', (): void => {
    const city = generateCity(),
      unit = Unit.build(city);

    expect(unit).to.instanceof(Unit);
    expect(unit.city()).to.equal(city);
    expect(unit.player()).to.equal(city.player());
    expect(unit.tile()).to.equal(city.tile());
  });

  it('should be possible to set the `Tile`', (): void => {
    const originalTile = generateTile(),
      unit = new Unit(null, new Player(), originalTile),
      newTile = generateTile();

    expect(unit.tile()).to.equal(originalTile);

    unit.setTile(newTile);

    expect(unit.tile()).to.equal(newTile);
  });

  it('should be possible to set `waiting`', (): void => {
    const unit = new Unit(null, new Player(), generateTile());

    expect(unit.waiting()).to.false;

    unit.setWaiting(true);

    expect(unit.waiting()).to.true;
  });
  it('should have no name of its own, and no `name` key, until named', (): void => {
    const unit = new Unit(null, new Player(), generateTile());

    expect(unit.name()).to.null;
    expect(Object.keys(unit)).not.to.include('_name');
    expect(unit.stateKeys()).not.to.include('_name');
    expect(unit.keys()).not.to.include('name');
  });

  it('should keep the name it is given, with a key to send it and a field to save it', (): void => {
    const unit = new Unit(null, new Player(), generateTile());

    unit.setName('Ada');

    expect(unit.name()).to.equal('Ada');
    expect(unit.stateKeys()).to.include('_name');
    expect(unit.keys()).to.include('name');

    unit.setName('Grace');

    expect(unit.name()).to.equal('Grace');
    expect(unit.keys().filter((key) => key === 'name')).to.length(1);
  });

  it("should go back to its kind's name when its name is taken away", (): void => {
    const unit = new Unit(null, new Player(), generateTile());

    unit.setName('Ada');
    unit.setName(null);

    expect(unit.name()).to.null;
    expect(Object.keys(unit)).not.to.include('_name');

    unit.setName('Ada');
    unit.setName('');

    expect(unit.name()).to.null;
  });

  it('should lose the name its old owner gave it when it changes hands, before the `Transferred` `Rule`s', (): void => {
    const ruleRegistry = new RuleRegistry(),
      original = new Player(),
      recipient = new Player(),
      unit = new Unit(null, original, generateTile(), ruleRegistry);

    const seenByRules: [string | null, string | null | undefined][] = [];

    // A rule may name the unit for its new owner, so the name is gone by the time the rules run, and they're told what
    //  it was.
    ruleRegistry.register(
      new Transferred(
        new Effect(
          (
            transferred: Unit,
            _to: Player,
            _from: Player,
            previousName?: string | null
          ) => seenByRules.push([transferred.name(), previousName])
        )
      )
    );

    unit.setName('Ada');
    unit.transfer(recipient);

    expect(unit.name()).to.null;
    expect(Object.keys(unit)).not.to.include('_name');

    unit.transfer(original);

    expect(seenByRules).to.eql([
      [null, 'Ada'],
      [null, null],
    ]);
  });

  it('should keep a name a `Transferred` `Rule` gives back', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), generateTile(), ruleRegistry);

    ruleRegistry.register(
      new Transferred(
        new Effect(
          (
            transferred: Unit,
            _to: Player,
            _from: Player,
            previousName?: string | null
          ) => transferred.setName(previousName ?? null)
        )
      )
    );

    unit.setName('Leonardo da Vinci');
    unit.transfer(new Player());

    expect(unit.name()).to.equal('Leonardo da Vinci');
  });

  it('should read a unit loaded from a save made before units had names as unnamed', (): void => {
    const unit = Object.create(Unit.prototype) as Unit;

    expect(unit.name()).to.null;
  });
});
