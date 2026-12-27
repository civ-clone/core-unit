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
import SquareTopology from '@civ-clone/core-world/SquareTopology';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Tileset from '@civ-clone/core-world/Tileset';
import Unit from '../Unit';
import UnitLoss from '../UnitLoss';
import UnitLossRegistry from '../UnitLossRegistry';
import VisibilityRule from '../Rules/Visibility';
import World from '@civ-clone/core-world/World';
import Yield from '@civ-clone/core-yield/Yield';
import { Action as ActionRule, unitAction } from '../Rules/Action';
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

  it('should have nothing to do in a direction with no tile, off an edge of a world that does not wrap', (): void => {
    const ruleRegistry = new RuleRegistry(),
      tile = generateTile(),
      beyond = generateTile(),
      unit = new Unit(null, new Player(), tile, ruleRegistry),
      asked: unknown[] = [];

    // As a tile in the north-west corner of a world with edges answers, from
    // core-world 0.1.28: no tile to the north or west.
    (
      tile as unknown as { neighbour: (direction: string) => unknown }
    ).neighbour = (direction: string): unknown =>
      direction.includes('n') || direction.includes('w') ? null : beyond;
    tile.getNeighbour = (): never => {
      throw new RangeError('there is no tile there');
    };

    ruleRegistry.register(
      new ActionRule(
        new Effect((unit: Unit, to: unknown): Action => {
          asked.push(to);

          return new Action(unit.tile(), unit.tile(), unit, ruleRegistry);
        })
      )
    );

    const neighbourActions = unit.actionsForNeighbours();

    expect(neighbourActions)
      .to.an('object')
      .with.keys('e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w');
    expect(
      Object.entries(neighbourActions).map(([direction, actions]) => [
        direction,
        actions.length,
      ])
    ).to.eql([
      ['n', 0],
      ['ne', 0],
      ['e', 1],
      ['se', 1],
      ['s', 1],
      ['sw', 0],
      ['w', 0],
      ['nw', 0],
    ]);
    // The rules are never asked about a tile that is not there.
    expect(asked).to.eql([beyond, beyond, beyond]);

    expect(unit.actions('n')).to.eql([]);
    expect(unit.actions('nw')).to.eql([]);
    expect(unit.actions('e')).length(1);
    expect(asked).length(4);
  });

  // Needs a core-world whose worlds can have edges (0.1.28): with an older one
  // installed there is no such world to stand in.
  (typeof (World.prototype as unknown as { wrapsX?: unknown }).wrapsX ===
    'function'
    ? it
    : it.skip)(
    'should offer a unit in the corner of a world with edges only the tiles that are there',
    (): void => {
      const ruleRegistry = new RuleRegistry(),
        world = new World(
          new Generator(3, 3, {
            topology: new (SquareTopology as unknown as new (
              width: number,
              height: number,
              wrapY: boolean,
              wrapX: boolean
            ) => SquareTopology)(3, 3, false, false),
          })
        );

      for (let y = 0; y < 3; y++) {
        for (let x = 0; x < 3; x++) {
          world.register(new Tile(x, y, new Terrain(), world));
        }
      }

      const unit = new Unit(null, new Player(), world.get(0, 0), ruleRegistry);

      ruleRegistry.register(...unitAction(Action, [Unit]));

      const neighbourActions = unit.actionsForNeighbours();

      expect(
        Object.entries(neighbourActions)
          .filter(([, actions]) => actions.length)
          .map(([direction, [action]]) => [
            direction,
            action.to().x(),
            action.to().y(),
          ])
      ).to.eql([
        ['e', 1, 0],
        ['se', 1, 1],
        ['s', 0, 1],
      ]);
      expect(Object.keys(neighbourActions)).length(8);
      expect(unit.actions('nw')).to.eql([]);
      expect(unit.actions('se')[0].to()).to.equal(world.get(1, 1));
      // From the middle, every direction has a tile.
      expect(
        Object.values(unit.actionsForNeighbours(world.get(1, 1))).filter(
          (actions) => actions.length === 1
        )
      ).length(8);
    }
  );

  it('should ask a tile from before `neighbour` for its neighbour as it always has', (): void => {
    const ruleRegistry = new RuleRegistry(),
      tile = generateTile(),
      beyond = generateTile(),
      unit = new Unit(null, new Player(), tile, ruleRegistry);

    (tile as unknown as { neighbour: unknown }).neighbour = undefined;
    tile.getNeighbour = (): Tile => beyond;

    ruleRegistry.register(...unitAction(Action, [Unit]));

    expect(unit.actions('n')).length(1);
    expect(unit.actions('n')[0].to()).to.equal(beyond);
    expect(unit.actionsForNeighbours().sw).length(1);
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

  // civ-clone/web-renderer#2376: losing a unit can defeat its player, and that destroys all of the player's units.
  it('should count and announce one loss when it is destroyed again from inside its own destruction', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unitLossRegistry = new UnitLossRegistry(),
      announced: Unit[] = [],
      player = new Player(),
      enemy = new Player(),
      [unit, other] = [1, 2].map(
        () => new Unit(null, player, generateTile(), ruleRegistry)
      );
    let defeated = false;

    ruleRegistry.register(
      // The defeat, once, as a player out of the game isn't defeated again.
      new Destroyed(
        new Effect((): void => {
          if (defeated) {
            return;
          }

          defeated = true;

          [unit, other].forEach((lost: Unit): void => lost.destroy(enemy));
        })
      ),
      new Destroyed(
        new Criterion((lost: Unit): boolean => !lost.destroyed()),
        new Effect((lost: Unit): void => {
          unitLossRegistry.record(player, lost.sourceClass() as typeof Unit);
        })
      ),
      new Destroyed(
        new Effect((lost: Unit): void => {
          announced.push(lost);
        })
      ),
      new Destroyed(new Effect((lost: Unit): void => lost.setDestroyed()))
    );

    unit.destroy(enemy);

    expect(announced.map((lost: Unit): string => lost.id())).to.eql([
      other.id(),
      unit.id(),
    ]);
    expect(
      unitLossRegistry
        .getByPlayer(player)
        .map((unitLoss: UnitLoss): number => unitLoss.count())
    ).to.eql([2]);
    expect([unit.destroyed(), other.destroyed()]).to.eql([true, true]);
  });

  it('should process its `Destroyed` `Rule`s again once an earlier destruction is over, or has failed', (): void => {
    const ruleRegistry = new RuleRegistry(),
      unit = new Unit(null, new Player(), generateTile(), ruleRegistry);
    let runs = 0;

    ruleRegistry.register(
      new Destroyed(
        new Effect((): void => {
          if (++runs === 1) {
            throw new Error('failed');
          }
        })
      )
    );

    expect((): void => unit.destroy()).to.throw('failed');

    unit.destroy();
    unit.destroy();

    expect(runs).to.equal(3);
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
