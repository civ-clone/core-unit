import Busy from './Busy';
import Rule from '@civ-clone/core-rule/Rule';
/**
 * Whether the job that puts a unit into `BusyRule` is one several workers can do together: terrain work, not sleeping
 *  or fortifying, which are `DelayedAction`s too. Any `true` makes it one.
 *
 * It says what a job is, and on its own changes nothing: whether work is shared at all is `SharedWork`'s to say. So a
 *  package that adds a job of its own (a camp, an oil well) registers one of these for it, whatever the rule set.
 */
export declare class SharedJob extends Rule<[typeof Busy], boolean> {}
export default SharedJob;
