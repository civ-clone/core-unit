import {
  PendingEffect,
  PendingEffectRegistry,
} from '@civ-clone/core-pending-effect';
import Busy from '../Rules/Busy';
import BusyRegistry from '../BusyRegistry';
import Criterion from '@civ-clone/core-rule/Criterion';
import DelayedAction from '../DelayedAction';
import Effect from '@civ-clone/core-rule/Effect';
import Generator from '@civ-clone/core-world-generator/Generator';
import Player from '@civ-clone/core-player/Player';
import RuleRegistry from '@civ-clone/core-rule/RuleRegistry';
import SharedJob from '../Rules/SharedJob';
import SharedWork, { WorkSharing } from '../Rules/SharedWork';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Turn from '@civ-clone/core-turn-based-game/Turn';
import Unit from '../Unit';
import UnitRegistry from '../UnitRegistry';
import WorkRate from '../Rules/WorkRate';
import World from '@civ-clone/core-world/World';
import { expect } from 'chai';
import { registerDelayedAction } from '../registerDelayedAction';
import { workWithHelp } from '../sharedWork';

class Building extends Busy {}
class Digging extends Busy {}
class Resting extends Busy {}

const handlers = new Map<typeof Busy, string>([
  [Building, 'test:build'],
  [Digging, 'test:dig'],
  [Resting, 'test:rest'],
]);

class Team extends Unit {}

// Whose the work is: the job's, or the worker's that holds it, taking over from all the others or the newest alone.
type Mode = 'off' | 'job' | 'all' | 'newest';

const setUp = (mode: Mode = 'job') => {
  const busyRegistry = new BusyRegistry(),
    pendingEffects = new PendingEffectRegistry(),
    ruleRegistry = new RuleRegistry(),
    turn = new Turn(),
    units = new UnitRegistry(),
    world = new World(new Generator(2, 1)),
    here = new Tile(0, 0, new Terrain(), world),
    there = new Tile(1, 0, new Terrain(), world),
    player = new Player(),
    done: [string, Unit][] = [];

  turn.set(1);

  ruleRegistry.register(
    new SharedJob(
      new Criterion(
        (BusyRule: typeof Busy): boolean =>
          BusyRule === Building || BusyRule === Digging
      ),
      new Effect((): boolean => true)
    ),
    new WorkRate(
      new Criterion((unit: Unit): boolean => unit instanceof Team),
      new Effect((): number => 2)
    )
  );

  if (mode !== 'off') {
    ruleRegistry.register(
      new SharedWork(
        new Effect(
          (): WorkSharing =>
            mode === 'job'
              ? { keepsWork: false, units }
              : {
                  keepsWork: true,
                  takesFrom: (unit: Unit, others: Unit[]): Unit[] =>
                    mode === 'all' ? others : others.slice(-1),
                  units,
                }
        )
      )
    );
  }

  handlers.forEach((handler, BusyRule): void =>
    registerDelayedAction(
      {
        BusyRule,
        handler,
        action: (unit: Unit) =>
          new DelayedAction(
            unit.tile(),
            unit.tile(),
            unit,
            ruleRegistry,
            turn,
            pendingEffects
          ),
        complete: (unit: Unit): void => {
          done.push([handler, unit]);
        },
      },
      pendingEffects,
      busyRegistry,
      ruleRegistry,
      turn
    )
  );

  const worker = (
      UnitType: typeof Unit = Unit,
      owner: Player = player
    ): Unit => {
      const unit = new UnitType(null, owner, here, ruleRegistry);

      units.register(unit);

      return unit;
    },
    // A job of `cost` turns' work, which `perform` is given as what is left after this turn's.
    order = (unit: Unit, cost: number, BusyRule: typeof Busy = Building) =>
      new DelayedAction(
        unit.tile(),
        unit.tile(),
        unit,
        ruleRegistry,
        turn,
        pendingEffects
      ).perform(
        Math.max(0, cost - (unit instanceof Team ? 2 : 1)),
        handlers.get(BusyRule)!,
        BusyRule
      ),
    // As base-player's `resetUnits` starts a player's turn.
    nextTurn = (): void => {
      turn.increment();
      units.entries().forEach((unit: Unit): void => {
        unit.moves().set(1);

        const busy = unit.busy();

        if (!busy) {
          unit.setActive();
        } else if (busy.validate()) {
          busy.process();
        }
      });
    },
    // The turns until everything under way is done.
    finish = (): number => {
      let turns = 0;

      while (done.length === 0 && turns < 50) {
        nextTurn();
        turns++;
      }

      return turns;
    },
    endTurns = (): number[] =>
      pendingEffects
        .entries()
        .map((effect: PendingEffect): number => Number(effect.data().endTurn));

  return {
    busyRegistry,
    context: { pendingEffects, ruleRegistry, turn },
    done,
    endTurns,
    finish,
    here,
    nextTurn,
    order,
    pendingEffects,
    there,
    turn,
    units,
    worker,
  };
};

describe('sharedWork', (): void => {
  it('should leave a job as it was when no rule has work shared', (): void => {
    const { done, finish, order, pendingEffects, worker } = setUp('off'),
      first = worker(),
      second = worker();

    order(first, 10);
    order(second, 10);

    expect(
      pendingEffects.entries().map((effect: PendingEffect) => effect.data())
    ).to.deep.equal([{ endTurn: '10' }, { endTurn: '10' }]);
    expect(finish()).to.equal(9);
    expect(done.length).to.equal(2);
  });

  (['job', 'all', 'newest'] as Mode[]).forEach((mode: Mode): void => {
    it(`should take one worker as long as ever (${mode})`, (): void => {
      [1, 2, 3, 4, 5, 10, 15].forEach((cost: number): void =>
        [Unit, Team].forEach((UnitType: typeof Unit): void => {
          const [alone, sharing] = [setUp('off'), setUp(mode)].map(
            ({ done, finish, order, worker }) => {
              order(worker(UnitType), cost);

              return done.length > 0 ? 0 : finish();
            }
          );

          expect(sharing, `${UnitType.name} ${cost}`).to.equal(alone);
        })
      );
    });

    it(`should add two workers' work together (${mode})`, (): void => {
      const { done, finish, order, pendingEffects, worker } = setUp(mode),
        first = worker(),
        second = worker();

      order(first, 10);
      order(second, 10);

      // 2 this turn, and 2 each turn after.
      expect(finish()).to.equal(4);
      expect(done.length).to.equal(1);
      expect(pendingEffects.entries()).to.deep.equal([]);
      [first, second].forEach((unit: Unit): void => {
        expect(unit.busy()).to.equal(null);
        expect(unit.active()).to.equal(true);
        expect(unit.moves().value()).to.equal(1);
      });
    });
  });

  it("should count a team's rate once", (): void => {
    const { finish, order, worker } = setUp();

    order(worker(Team), 15);
    order(worker(), 15);

    // 3 a turn.
    expect(finish()).to.equal(4);
  });

  it('should take from as many as the rule says', (): void => {
    const [all, newest] = (['all', 'newest'] as Mode[]).map(
      (mode: Mode): number => {
        const { finish, order, worker } = setUp(mode),
          workers = [worker(), worker(), worker()];

        workers.forEach((unit: Unit): void => order(unit, 10));

        return finish();
      }
    );

    // 3, 6, 9, 12; and 2, 4, 7, 10, as Civilization II's do.
    expect([all, newest]).to.deep.equal([3, 3]);

    const [allLong, newestLong] = (['all', 'newest'] as Mode[]).map(
      (mode: Mode): number => {
        const { finish, order, worker } = setUp(mode),
          workers = [worker(), worker(), worker()];

        workers.forEach((unit: Unit): void => order(unit, 15));

        return finish();
      }
    );

    expect([allLong, newestLong]).to.deep.equal([4, 5]);
  });

  it('should finish at once, and only once, when whoever joins brings it to what it needs', (): void => {
    const { done, nextTurn, order, pendingEffects, worker } = setUp(),
      first = worker(),
      second = worker();

    order(first, 4);
    nextTurn();
    nextTurn();
    expect(done).to.deep.equal([]);

    order(second, 4);

    expect(done).to.deep.equal([['test:build', second]]);
    expect(pendingEffects.entries()).to.deep.equal([]);

    // Both have done their work for the turn.
    [first, second].forEach((unit: Unit): void => {
      expect(unit.busy()).to.equal(null);
      expect(unit.active()).to.equal(false);
      expect(unit.moves().value()).to.equal(0);
    });

    nextTurn();
    expect(done.length).to.equal(1);
    expect(first.active()).to.equal(true);
  });

  it("should only share with the player's own workers, at the same job, on the same tile", (): void => {
    const { finish, order, there, units, worker } = setUp(),
      apart = worker();

    order(worker(), 10);
    order(worker(Unit, new Player()), 10);
    order(worker(), 11, Digging);
    apart.setTile(there);
    expect(units.getByTile(there)).to.deep.equal([apart]);
    order(apart, 10);

    expect(finish()).to.equal(9);
  });

  it("should not share what isn't a shared job", (): void => {
    const { finish, order, pendingEffects, worker } = setUp();

    order(worker(), 10, Resting);
    order(worker(), 10, Resting);

    expect(pendingEffects.entries()[0].data()).to.deep.equal({ endTurn: '10' });
    expect(finish()).to.equal(9);
  });

  it('should have the worker that leaves take the work it holds, where the work is its own', (): void => {
    const { done, finish, nextTurn, order, there, worker } = setUp('all'),
      first = worker(),
      second = worker();

    order(first, 10);
    order(second, 10);
    nextTurn();

    // 4 done, all of it held by the second, which worked last.
    second.setBusy();
    second.setTile(there);

    expect(finish()).to.equal(10);
    expect(done).to.deep.equal([['test:build', first]]);
  });

  // Alone, a job of 10 is done 9 turns after the order.
  describe("a job's own work", (): void => {
    const leaving: {
      [how: string]: (unit: Unit, setting: ReturnType<typeof setUp>) => void;
    } = {
      'is sent elsewhere': (unit, { there }) => {
        unit.setBusy();
        unit.setTile(there);
      },
      'is woken': (unit) => unit.setBusy(),
      'is given another job': (unit, { order }) => {
        unit.setBusy();
        order(unit, 20, Digging);
      },
      dies: (unit, { units }) => {
        unit.setDestroyed();
        units.unregister(unit);
      },
      'changes hands': (unit) => {
        unit.setBusy();
        unit.transfer(new Player());
      },
    };

    Object.entries(leaving).forEach(([how, leave]): void => {
      (['first', 'second'] as const).forEach((which): void =>
        it(`should stay with whoever is still at it when the ${which} ${how}`, (): void => {
          [1, 2, 3].forEach((helpedFor: number): void => {
            const setting = setUp(),
              { done, nextTurn, order, turn, worker } = setting,
              first = worker(),
              second = worker(),
              stays = which === 'first' ? second : first;

            order(first, 10);
            order(second, 10);

            for (let turns = 1; turns < helpedFor; turns++) {
              nextTurn();
            }

            leave(which === 'first' ? first : second, setting);

            while (
              !done.some(([handler]) => handler === 'test:build') &&
              turn.value() < 50
            ) {
              nextTurn();
            }

            // 2 a turn while helped, and 1 after.
            expect(turn.value() - 1, `${helpedFor}`).to.equal(9 - helpedFor);
            expect(turn.value() - 1).to.be.lessThan(9);
            expect(done.filter(([handler]) => handler === 'test:build')).to.eql(
              [['test:build', stays]]
            );
          });
        })
      );
    });

    it('should not be slower for a helper that comes and goes at any time', (): void => {
      for (let joins = 0; joins < 9; joins++) {
        for (let leaves = joins; leaves < 9; leaves++) {
          const { done, nextTurn, order, turn, worker } = setUp(),
            first = worker();

          order(first, 10);

          let helper: Unit | null = null;

          for (let turns = 0; done.length === 0 && turns < 50; turns++) {
            if (turns > 0) {
              nextTurn();
            }

            if (turns === joins && done.length === 0) {
              helper = worker();
              order(helper, 10);
            }

            if (turns === leaves) {
              helper?.setBusy();
            }
          }

          expect(turn.value() - 1, `${joins}-${leaves}`).to.be.at.most(9);
        }
      }
    });

    it('should count once for one that leaves and comes back', (): void => {
      const { done, nextTurn, order, turn, worker } = setUp(),
        first = worker(),
        second = worker();

      order(first, 10);
      order(second, 10);
      second.setBusy();
      nextTurn();
      nextTurn();
      // 4 done, 2 of them while it was away.
      order(second, 10);

      while (done.length === 0) {
        nextTurn();
      }

      // 5 with its turn's, then 7, 9, 11.
      expect(turn.value()).to.equal(6);
    });

    it('should give one that left no start on the same job there once it is done', (): void => {
      const { done, finish, nextTurn, order, pendingEffects, worker } = setUp(),
        first = worker(),
        second = worker();

      order(first, 10);
      order(second, 10);
      nextTurn();
      second.setBusy();
      finish();
      expect(pendingEffects.entries()).to.deep.equal([]);

      done.splice(0);
      order(second, 10);
      expect(finish()).to.equal(9);
    });
  });

  it('should leave the others their own when a worker holding none leaves or dies', (): void => {
    [
      (unit: Unit): void => unit.setBusy(),
      (unit: Unit): void => unit.setDestroyed(),
    ].forEach((leave): void => {
      const { finish, nextTurn, order, worker } = setUp(),
        first = worker(),
        second = worker();

      order(first, 10);
      order(second, 10);
      nextTurn();
      leave(first);

      // 4 done, 6 to do.
      expect(finish()).to.equal(6);
    });
  });

  it('should leave none busy with the job once it is done, whether dead or taken elsewhere, so that a save of them loads', (): void => {
    const leaving: ((unit: Unit, setting: ReturnType<typeof setUp>) => void)[] =
      [
        // As a game's rules destroy one: still registered, and still busy.
        (unit) => unit.setDestroyed(),
        (unit, { there }) => unit.setTile(there),
      ];

    leaving.forEach((leave): void => {
      const setting = setUp(),
        { finish, order, pendingEffects, units, worker } = setting,
        first = worker(),
        second = worker();

      order(first, 10);
      order(second, 10);
      leave(second, setting);
      finish();

      expect(pendingEffects.entries()).to.deep.equal([]);
      units.entries().forEach((unit: Unit): void => {
        expect(unit.busy()).to.equal(null);
      });
    });
  });

  it('should lose the work with the worker that held it when it dies, where the work is its own', (): void => {
    const { done, finish, nextTurn, order, units, worker } = setUp('all'),
      first = worker(),
      second = worker();

    order(first, 10);
    order(second, 10);
    nextTurn();

    // 4 done, all of it held by the second, which worked last.
    second.setDestroyed();
    units.unregister(second);

    expect(finish()).to.equal(10);
    expect(done).to.deep.equal([['test:build', first]]);
  });

  it('should carry on where it left off with the same job on the same tile, once a turn', (): void => {
    const { finish, nextTurn, order, pendingEffects, worker } = setUp(),
      unit = worker();

    order(unit, 10);
    nextTurn();
    nextTurn();
    unit.setBusy();
    order(unit, 10);

    expect(pendingEffects.entries().length).to.equal(1);
    expect(pendingEffects.entries()[0].data().work).to.equal('3');
    expect(finish()).to.equal(7);
  });

  it('should bring its work to another job only where the rule says so', (): void => {
    const [kept, dropped] = (['all', 'job'] as Mode[]).map((mode): number => {
      const { finish, nextTurn, order, there, worker } = setUp(mode),
        unit = worker();

      order(unit, 10);
      nextTurn();
      nextTurn();
      unit.setBusy();
      nextTurn();
      unit.setTile(there);
      order(unit, 10, Digging);

      return finish();
    });

    expect([kept, dropped]).to.deep.equal([6, 9]);
  });

  it("should say when the job will be done as workers come and go, everyone's the same", (): void => {
    const { done, endTurns, nextTurn, order, turn, worker } = setUp('newest'),
      first = worker(),
      second = worker(Team);

    order(first, 15);
    expect(endTurns()).to.deep.equal([15]);

    nextTurn();
    expect(endTurns()).to.deep.equal([15]);

    // 2 done, and 3 a turn from now: 4 this turn, then 7, 10, 13, 16.
    order(second, 15);
    expect(endTurns()).to.deep.equal([6, 6]);

    nextTurn();
    expect(endTurns()).to.deep.equal([6, 6]);

    first.setBusy();
    nextTurn();
    // The second's 7 done, and 2 a turn: 9, 11, 13, 15.
    expect(endTurns()[1]).to.equal(7);

    while (done.length === 0) {
      nextTurn();
    }

    expect(turn.value()).to.equal(7);
  });

  describe('a game saved before work was shared', (): void => {
    const saved = (unit: Unit, setting: ReturnType<typeof setUp>): void => {
      setting.pendingEffects.register(
        new PendingEffect('test:build', unit, { endTurn: '10' })
      );
      unit.setBusy(
        setting.busyRegistry.rebuild('Building', unit, {
          pendingEffects: setting.pendingEffects,
          rules: setting.context.ruleRegistry,
          turn: setting.turn,
        })
      );
    };

    it('should finish what it had under way', (): void => {
      const setting = setUp(),
        first = setting.worker(),
        second = setting.worker();

      saved(first, setting);
      saved(second, setting);

      expect(setting.finish()).to.equal(9);
      expect(setting.done.length).to.equal(1);
      expect(second.busy()).to.equal(null);
      expect(setting.pendingEffects.entries()).to.deep.equal([]);
    });

    it('should share what is left of it with a worker that joins', (): void => {
      const setting = setUp(),
        first = setting.worker();

      saved(first, setting);
      setting.turn.set(4);
      // 4 done, and 6 to do.
      setting.order(setting.worker(), 10);

      expect(setting.endTurns()).to.deep.equal([7, 7]);
      expect(setting.finish()).to.equal(3);
    });
  });

  it('should carry on after a load', (): void => {
    const setting = setUp(),
      first = setting.worker(),
      second = setting.worker();

    setting.order(first, 10);
    setting.order(second, 10);
    setting.nextTurn();

    // As a load leaves them: the same data, and rules built from it.
    [first, second].forEach((unit: Unit): void =>
      unit.setBusy(
        setting.busyRegistry.rebuild('Building', unit, {
          pendingEffects: setting.pendingEffects,
          rules: setting.context.ruleRegistry,
          turn: setting.turn,
        })
      )
    );

    expect(setting.finish()).to.equal(3);
    expect(setting.done.length).to.equal(1);
  });

  it("should load a unit given the same job again with the later one's turn", (): void => {
    const { busyRegistry, context, order, pendingEffects, turn, worker } =
        setUp('off'),
      unit = worker();

    order(unit, 5);
    unit.setBusy();
    turn.set(3);
    order(unit, 5);

    const busy = busyRegistry.rebuild('Building', unit, {
      pendingEffects,
      rules: context.ruleRegistry,
      turn,
    });

    turn.set(5);
    expect(busy.validate()).to.equal(false);
    turn.set(7);
    expect(busy.validate()).to.equal(true);
  });

  describe('workWithHelp', (): void => {
    it('should say what a helper would save', (): void => {
      const { context, order, there, worker } = setUp(),
        first = worker(),
        helper = worker();

      helper.setTile(there);
      order(first, 10);

      expect(workWithHelp(first, helper, 0, context)).to.deep.equal({
        job: 10,
        alone: 9,
        helped: 4,
      });
      // 1, 2, 3 and 1, 6, 8, 10.
      expect(workWithHelp(first, helper, 3, context)).to.deep.equal({
        job: 10,
        alone: 9,
        helped: 6,
      });
      expect(workWithHelp(first, helper, 20, context)!.helped).to.equal(9);
    });

    it('should say there is none to give where work is not shared', (): void => {
      const shared = setUp(),
        off = setUp('off');

      expect(
        workWithHelp(shared.worker(), shared.worker(), 0, shared.context)
      ).to.equal(null);

      const [first, helper] = [off.worker(), off.worker()];

      off.order(first, 10);
      expect(workWithHelp(first, helper, 0, off.context)).to.equal(null);

      const [resting, other] = [shared.worker(), shared.worker()];

      shared.order(resting, 10, Resting);
      expect(workWithHelp(resting, other, 0, shared.context)).to.equal(null);
    });
  });
});
