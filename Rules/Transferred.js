"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Transferred = void 0;
const Rule_1 = require("@civ-clone/core-rule/Rule");
// The unit, who has it now, who had it, and the name of its own it had (`Unit#transfer`), which it has lost: `null` if
//  it had none. A rule may give a name back, as one that wasn't its old owner's to give (a great person's).
class Transferred extends Rule_1.default {
}
exports.Transferred = Transferred;
exports.default = Transferred;
//# sourceMappingURL=Transferred.js.map