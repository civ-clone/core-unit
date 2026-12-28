import {
  MissingPendingEffectError,
  registerDelayedAction,
} from '../registerDelayedAction';
import {
  PendingEffect,
  PendingEffectRegistry,
} from '@civ-clone/core-pending-effect';
import BusyRegistry, { BusyContext, BusyFactory } from '../BusyRegistry';
import Busy from '../Rules/Busy';
import DelayedAction from '../DelayedAction';
import Generator from '@civ-clone/core-world-generator/Generator';
import Player from '@civ-clone/core-player/Player';
import RuleRegistry from '@civ-clone/core-rule/RuleRegistry';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Turn from '@civ-clone/core-turn-based-game/Turn';
import Unit from '../Unit';
import World from '@civ-clone/core-world/World';
import { expect } from 'chai';

class Working extends Busy {}

const HANDLER = 'core-unit-test:complete';

// The registries a plugin registers against at import — the singletons, in
// the game — and a game loaded alongside it with registries of its own, which
// is what `core-save-game`'s `gameForLoad` builds (civ-clone/web-renderer#245).
const setUp = () => {
  const busyRegistry = new BusyRegistry(),
    importedEffects = new PendingEffectRegistry(),
    importedTurn = new Turn(),
    loadingEffects = new PendingEffectRegistry(),
    loadingTurn = new Turn(),
    completed: Unit[] = [],
    built: Unit[] = [],
    contexts: BusyContext[] = [],
    unit = new Unit(
      null,
      new Player(),
      new Tile(0, 0, new Terrain(), new World(new Generator(1, 1))),
      new RuleRegistry()
    );

  registerDelayedAction(
    {
      BusyRule: Working,
      handler: HANDLER,
      action: (unit: Unit, context: BusyContext) => {
        built.push(unit);
        contexts.push(context);

        return new DelayedAction(unit.tile(), unit.tile(), unit);
      },
      complete: (unit: Unit): void => {
        completed.push(unit);
      },
    },
    importedEffects,
    busyRegistry,
    new RuleRegistry(),
    importedTurn
  );

  // As `hydrate` leaves it: the effect registered in the loading game only.
  loadingTurn.set(4);
  loadingEffects.register(new PendingEffect(HANDLER, unit, { endTurn: '5' }));

  return {
    built,
    busyRegistry,
    contexts,
    completed,
    importedEffects,
    loadingEffects,
    loadingTurn,
    unit,
  };
};

describe('registerDelayedAction', (): void => {
  it('should cancel only the interrupted work when another order takes its place', (): void => {
    const { completed, importedEffects, unit } = setUp(),
      turn = new Turn(),
      action = new DelayedAction(
        unit.tile(),
        unit.tile(),
        unit,
        new RuleRegistry(),
        turn,
        importedEffects
      );

    action.perform(5, HANDLER, Working);
    const first = unit.busy()!,
      [original] = importedEffects.getByTarget(unit);

    unit.setBusy(first);
    expect(importedEffects.getByTarget(unit)).to.deep.equal([original]);

    // The replacement is registered before setBusy, even for the same job.
    action.perform(1, HANDLER, Working);
    const remaining = importedEffects.getByTarget(unit);

    expect(remaining).to.have.length(1);
    expect(remaining[0]).not.to.equal(original);
    expect(completed).to.be.empty;

    turn.increment();
    unit.busy()!.process();

    expect(completed).to.deep.equal([unit]);
    expect(importedEffects.entries()).to.be.empty;
    expect(unit.busy()).to.equal(null);
  });

  it('should drop unfinished work when the unit is woken after a load', (): void => {
    const {
        built,
        busyRegistry,
        completed,
        loadingEffects,
        loadingTurn,
        unit,
      } = setUp(),
      other = new PendingEffect('unrelated', unit, {}),
      busy = busyRegistry.rebuild('Working', unit, {
        pendingEffects: loadingEffects,
        turn: loadingTurn,
      });

    loadingEffects.register(other);
    unit.setBusy(busy);
    unit.setBusy(null);

    expect(loadingEffects.getByTarget(unit)).to.deep.equal([other]);
    loadingTurn.increment();
    expect(busy.validate()).to.equal(false);
    busy.process();
    expect(built).to.be.empty;
    expect(completed).to.be.empty;
  });

  it('should forget the pending effect when a plain busy rule replaces the work', (): void => {
    const { busyRegistry, completed, loadingEffects, unit } = setUp(),
      next = new Busy();

    unit.setBusy(
      busyRegistry.rebuild('Working', unit, { pendingEffects: loadingEffects })
    );
    unit.setBusy(next);

    expect(loadingEffects.entries()).to.be.empty;
    expect(unit.busy()).to.equal(next);
    expect(completed).to.be.empty;
  });

  it('should keep the same effect when its rule is rebuilt', (): void => {
    const { busyRegistry, completed, loadingEffects, loadingTurn, unit } =
        setUp(),
      context = { pendingEffects: loadingEffects, turn: loadingTurn },
      [effect] = loadingEffects.getByTarget(unit);

    unit.setBusy(busyRegistry.rebuild('Working', unit, context));
    unit.setBusy(busyRegistry.rebuild('Working', unit, context));

    expect(loadingEffects.getByTarget(unit)).to.deep.equal([effect]);
    loadingTurn.increment();
    unit.busy()!.process();
    expect(completed).to.deep.equal([unit]);
    expect(loadingEffects.entries()).to.be.empty;
  });

  it("should find the unit's effect in the game it is being loaded into", (): void => {
    const { busyRegistry, loadingEffects, loadingTurn, unit } = setUp();

    expect(
      busyRegistry.rebuild('Working', unit, {
        pendingEffects: loadingEffects,
        turn: loadingTurn,
      })
    ).to.be.instanceOf(Working);
  });

  it("should finish on the loading game's turn, from its registry", (): void => {
    const { busyRegistry, completed, loadingEffects, loadingTurn, unit } =
      setUp();

    const busy = busyRegistry.rebuild('Working', unit, {
      pendingEffects: loadingEffects,
      rules: new RuleRegistry(),
      turn: loadingTurn,
    });

    expect(busy.validate()).to.equal(false);

    loadingTurn.increment();

    expect(busy.validate()).to.equal(true);

    busy.process();

    expect(completed).to.deep.equal([unit]);
    expect(loadingEffects.entries()).to.deep.equal([]);
  });

  it('should not build the action until the work finishes', (): void => {
    // An action is an entity, so building one while loading takes an id from
    // the counter the load has just restored, and saving the loaded game
    // again writes a different file.
    const { built, busyRegistry, loadingEffects, loadingTurn, unit } = setUp();

    const busy = busyRegistry.rebuild('Working', unit, {
      pendingEffects: loadingEffects,
      turn: loadingTurn,
    });

    expect(built).to.deep.equal([]);

    loadingTurn.increment();
    busy.process();

    expect(built).to.deep.equal([unit]);
  });

  it('should build the action for the game it is being loaded into', (): void => {
    // So a completion writes to that game's registries, not the ones at import
    // (civ-clone/web-renderer#248).
    const { busyRegistry, contexts, loadingEffects, loadingTurn, unit } =
        setUp(),
      context = { pendingEffects: loadingEffects, turn: loadingTurn };

    const busy = busyRegistry.rebuild('Working', unit, context);

    loadingTurn.increment();
    busy.process();

    expect(contexts).to.have.length(1);
    expect(contexts[0]).to.equal(context);
  });

  it('should build the action for the loading game when its registry finishes the work', (): void => {
    // The loading game's `pendingEffects` learns the handler on rebuild, and may
    // discharge the effect itself, with no performed action to hand over.
    const { busyRegistry, completed, contexts, loadingEffects, unit } = setUp(),
      context = { pendingEffects: loadingEffects };

    busyRegistry.rebuild('Working', unit, context);

    const [pendingEffect] = loadingEffects.getByTarget(unit);

    loadingEffects.discharge(pendingEffect);

    expect(completed).to.deep.equal([unit]);
    expect(contexts).to.have.length(1);
    expect(contexts[0]).to.equal(context);
  });

  it('should still use the registries it was registered with when given none', (): void => {
    const { busyRegistry, importedEffects, unit } = setUp();

    expect(() => busyRegistry.rebuild('Working', unit)).to.throw(
      MissingPendingEffectError,
      /carries no pending effect/
    );

    importedEffects.register(
      new PendingEffect(HANDLER, unit, { endTurn: '1' })
    );

    expect(busyRegistry.rebuild('Working', unit)).to.be.instanceOf(Working);
  });

  it('should be callable as `factory(unit)`, with no context at all', (): void => {
    // `BusyFactory` is exported, and its context is optional: a caller that
    // invokes a factory directly, rather than through `rebuild`, passes none.
    const busyRegistry = new BusyRegistry(),
      pendingEffects = new PendingEffectRegistry(),
      factories: BusyFactory[] = [],
      unit = new Unit(
        null,
        new Player(),
        new Tile(0, 0, new Terrain(), new World(new Generator(1, 1))),
        new RuleRegistry()
      );

    busyRegistry.register = (BusyType, factory: BusyFactory): void => {
      factories.push(factory);
    };

    registerDelayedAction(
      {
        BusyRule: Working,
        handler: HANDLER,
        action: (unit: Unit) =>
          new DelayedAction(unit.tile(), unit.tile(), unit),
        complete: (): void => {},
      },
      pendingEffects,
      busyRegistry,
      new RuleRegistry(),
      new Turn()
    );

    pendingEffects.register(new PendingEffect(HANDLER, unit, { endTurn: '1' }));

    const [factory] = factories;

    expect(factory(unit)).to.be.instanceOf(Working);
  });
});
