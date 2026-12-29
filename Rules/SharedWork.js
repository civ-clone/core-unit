"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SharedWork = void 0;
const Rule_1 = require("@civ-clone/core-rule/Rule");
/**
 * How `unit` shares the work of the job that puts it into `BusyRule`. The first answer is used. With no rule answering,
 *  each worker does the whole job itself, and a job finishes, is saved and takes ids exactly as it did before there was
 *  such a rule.
 *
 * Whoever needs to know whether workers work together (a computer player deciding whether to send another) asks
 *  `workSharing` (`sharedWork`), not which rule set is on.
 */
class SharedWork extends Rule_1.default {
}
exports.SharedWork = SharedWork;
exports.default = SharedWork;
//# sourceMappingURL=SharedWork.js.map