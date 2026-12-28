"use strict";
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // node_modules/events/events.js
  var require_events = __commonJS({
    "node_modules/events/events.js"(exports, module) {
      "use strict";
      var R = typeof Reflect === "object" ? Reflect : null;
      var ReflectApply = R && typeof R.apply === "function" ? R.apply : function ReflectApply2(target, receiver, args) {
        return Function.prototype.apply.call(target, receiver, args);
      };
      var ReflectOwnKeys;
      if (R && typeof R.ownKeys === "function") {
        ReflectOwnKeys = R.ownKeys;
      } else if (Object.getOwnPropertySymbols) {
        ReflectOwnKeys = function ReflectOwnKeys2(target) {
          return Object.getOwnPropertyNames(target).concat(Object.getOwnPropertySymbols(target));
        };
      } else {
        ReflectOwnKeys = function ReflectOwnKeys2(target) {
          return Object.getOwnPropertyNames(target);
        };
      }
      function ProcessEmitWarning(warning) {
        if (console && console.warn) console.warn(warning);
      }
      var NumberIsNaN = Number.isNaN || function NumberIsNaN2(value) {
        return value !== value;
      };
      function EventEmitter2() {
        EventEmitter2.init.call(this);
      }
      module.exports = EventEmitter2;
      module.exports.once = once;
      EventEmitter2.EventEmitter = EventEmitter2;
      EventEmitter2.prototype._events = void 0;
      EventEmitter2.prototype._eventsCount = 0;
      EventEmitter2.prototype._maxListeners = void 0;
      var defaultMaxListeners = 10;
      function checkListener(listener) {
        if (typeof listener !== "function") {
          throw new TypeError('The "listener" argument must be of type Function. Received type ' + typeof listener);
        }
      }
      Object.defineProperty(EventEmitter2, "defaultMaxListeners", {
        enumerable: true,
        get: function() {
          return defaultMaxListeners;
        },
        set: function(arg) {
          if (typeof arg !== "number" || arg < 0 || NumberIsNaN(arg)) {
            throw new RangeError('The value of "defaultMaxListeners" is out of range. It must be a non-negative number. Received ' + arg + ".");
          }
          defaultMaxListeners = arg;
        }
      });
      EventEmitter2.init = function() {
        if (this._events === void 0 || this._events === Object.getPrototypeOf(this)._events) {
          this._events = /* @__PURE__ */ Object.create(null);
          this._eventsCount = 0;
        }
        this._maxListeners = this._maxListeners || void 0;
      };
      EventEmitter2.prototype.setMaxListeners = function setMaxListeners(n) {
        if (typeof n !== "number" || n < 0 || NumberIsNaN(n)) {
          throw new RangeError('The value of "n" is out of range. It must be a non-negative number. Received ' + n + ".");
        }
        this._maxListeners = n;
        return this;
      };
      function _getMaxListeners(that) {
        if (that._maxListeners === void 0)
          return EventEmitter2.defaultMaxListeners;
        return that._maxListeners;
      }
      EventEmitter2.prototype.getMaxListeners = function getMaxListeners() {
        return _getMaxListeners(this);
      };
      EventEmitter2.prototype.emit = function emit(type) {
        var args = [];
        for (var i = 1; i < arguments.length; i++) args.push(arguments[i]);
        var doError = type === "error";
        var events = this._events;
        if (events !== void 0)
          doError = doError && events.error === void 0;
        else if (!doError)
          return false;
        if (doError) {
          var er;
          if (args.length > 0)
            er = args[0];
          if (er instanceof Error) {
            throw er;
          }
          var err = new Error("Unhandled error." + (er ? " (" + er.message + ")" : ""));
          err.context = er;
          throw err;
        }
        var handler2 = events[type];
        if (handler2 === void 0)
          return false;
        if (typeof handler2 === "function") {
          ReflectApply(handler2, this, args);
        } else {
          var len = handler2.length;
          var listeners = arrayClone(handler2, len);
          for (var i = 0; i < len; ++i)
            ReflectApply(listeners[i], this, args);
        }
        return true;
      };
      function _addListener(target, type, listener, prepend) {
        var m;
        var events;
        var existing;
        checkListener(listener);
        events = target._events;
        if (events === void 0) {
          events = target._events = /* @__PURE__ */ Object.create(null);
          target._eventsCount = 0;
        } else {
          if (events.newListener !== void 0) {
            target.emit(
              "newListener",
              type,
              listener.listener ? listener.listener : listener
            );
            events = target._events;
          }
          existing = events[type];
        }
        if (existing === void 0) {
          existing = events[type] = listener;
          ++target._eventsCount;
        } else {
          if (typeof existing === "function") {
            existing = events[type] = prepend ? [listener, existing] : [existing, listener];
          } else if (prepend) {
            existing.unshift(listener);
          } else {
            existing.push(listener);
          }
          m = _getMaxListeners(target);
          if (m > 0 && existing.length > m && !existing.warned) {
            existing.warned = true;
            var w = new Error("Possible EventEmitter memory leak detected. " + existing.length + " " + String(type) + " listeners added. Use emitter.setMaxListeners() to increase limit");
            w.name = "MaxListenersExceededWarning";
            w.emitter = target;
            w.type = type;
            w.count = existing.length;
            ProcessEmitWarning(w);
          }
        }
        return target;
      }
      EventEmitter2.prototype.addListener = function addListener(type, listener) {
        return _addListener(this, type, listener, false);
      };
      EventEmitter2.prototype.on = EventEmitter2.prototype.addListener;
      EventEmitter2.prototype.prependListener = function prependListener(type, listener) {
        return _addListener(this, type, listener, true);
      };
      function onceWrapper() {
        if (!this.fired) {
          this.target.removeListener(this.type, this.wrapFn);
          this.fired = true;
          if (arguments.length === 0)
            return this.listener.call(this.target);
          return this.listener.apply(this.target, arguments);
        }
      }
      function _onceWrap(target, type, listener) {
        var state = { fired: false, wrapFn: void 0, target, type, listener };
        var wrapped = onceWrapper.bind(state);
        wrapped.listener = listener;
        state.wrapFn = wrapped;
        return wrapped;
      }
      EventEmitter2.prototype.once = function once2(type, listener) {
        checkListener(listener);
        this.on(type, _onceWrap(this, type, listener));
        return this;
      };
      EventEmitter2.prototype.prependOnceListener = function prependOnceListener(type, listener) {
        checkListener(listener);
        this.prependListener(type, _onceWrap(this, type, listener));
        return this;
      };
      EventEmitter2.prototype.removeListener = function removeListener(type, listener) {
        var list, events, position, i, originalListener;
        checkListener(listener);
        events = this._events;
        if (events === void 0)
          return this;
        list = events[type];
        if (list === void 0)
          return this;
        if (list === listener || list.listener === listener) {
          if (--this._eventsCount === 0)
            this._events = /* @__PURE__ */ Object.create(null);
          else {
            delete events[type];
            if (events.removeListener)
              this.emit("removeListener", type, list.listener || listener);
          }
        } else if (typeof list !== "function") {
          position = -1;
          for (i = list.length - 1; i >= 0; i--) {
            if (list[i] === listener || list[i].listener === listener) {
              originalListener = list[i].listener;
              position = i;
              break;
            }
          }
          if (position < 0)
            return this;
          if (position === 0)
            list.shift();
          else {
            spliceOne(list, position);
          }
          if (list.length === 1)
            events[type] = list[0];
          if (events.removeListener !== void 0)
            this.emit("removeListener", type, originalListener || listener);
        }
        return this;
      };
      EventEmitter2.prototype.off = EventEmitter2.prototype.removeListener;
      EventEmitter2.prototype.removeAllListeners = function removeAllListeners(type) {
        var listeners, events, i;
        events = this._events;
        if (events === void 0)
          return this;
        if (events.removeListener === void 0) {
          if (arguments.length === 0) {
            this._events = /* @__PURE__ */ Object.create(null);
            this._eventsCount = 0;
          } else if (events[type] !== void 0) {
            if (--this._eventsCount === 0)
              this._events = /* @__PURE__ */ Object.create(null);
            else
              delete events[type];
          }
          return this;
        }
        if (arguments.length === 0) {
          var keys = Object.keys(events);
          var key;
          for (i = 0; i < keys.length; ++i) {
            key = keys[i];
            if (key === "removeListener") continue;
            this.removeAllListeners(key);
          }
          this.removeAllListeners("removeListener");
          this._events = /* @__PURE__ */ Object.create(null);
          this._eventsCount = 0;
          return this;
        }
        listeners = events[type];
        if (typeof listeners === "function") {
          this.removeListener(type, listeners);
        } else if (listeners !== void 0) {
          for (i = listeners.length - 1; i >= 0; i--) {
            this.removeListener(type, listeners[i]);
          }
        }
        return this;
      };
      function _listeners(target, type, unwrap) {
        var events = target._events;
        if (events === void 0)
          return [];
        var evlistener = events[type];
        if (evlistener === void 0)
          return [];
        if (typeof evlistener === "function")
          return unwrap ? [evlistener.listener || evlistener] : [evlistener];
        return unwrap ? unwrapListeners(evlistener) : arrayClone(evlistener, evlistener.length);
      }
      EventEmitter2.prototype.listeners = function listeners(type) {
        return _listeners(this, type, true);
      };
      EventEmitter2.prototype.rawListeners = function rawListeners(type) {
        return _listeners(this, type, false);
      };
      EventEmitter2.listenerCount = function(emitter, type) {
        if (typeof emitter.listenerCount === "function") {
          return emitter.listenerCount(type);
        } else {
          return listenerCount.call(emitter, type);
        }
      };
      EventEmitter2.prototype.listenerCount = listenerCount;
      function listenerCount(type) {
        var events = this._events;
        if (events !== void 0) {
          var evlistener = events[type];
          if (typeof evlistener === "function") {
            return 1;
          } else if (evlistener !== void 0) {
            return evlistener.length;
          }
        }
        return 0;
      }
      EventEmitter2.prototype.eventNames = function eventNames() {
        return this._eventsCount > 0 ? ReflectOwnKeys(this._events) : [];
      };
      function arrayClone(arr, n) {
        var copy = new Array(n);
        for (var i = 0; i < n; ++i)
          copy[i] = arr[i];
        return copy;
      }
      function spliceOne(list, index) {
        for (; index + 1 < list.length; index++)
          list[index] = list[index + 1];
        list.pop();
      }
      function unwrapListeners(arr) {
        var ret = new Array(arr.length);
        for (var i = 0; i < ret.length; ++i) {
          ret[i] = arr[i].listener || arr[i];
        }
        return ret;
      }
      function once(emitter, name) {
        return new Promise(function(resolve, reject) {
          function errorListener(err) {
            emitter.removeListener(name, resolver);
            reject(err);
          }
          function resolver() {
            if (typeof emitter.removeListener === "function") {
              emitter.removeListener("error", errorListener);
            }
            resolve([].slice.call(arguments));
          }
          ;
          eventTargetAgnosticAddListener(emitter, name, resolver, { once: true });
          if (name !== "error") {
            addErrorHandlerIfEventEmitter(emitter, errorListener, { once: true });
          }
        });
      }
      function addErrorHandlerIfEventEmitter(emitter, handler2, flags) {
        if (typeof emitter.on === "function") {
          eventTargetAgnosticAddListener(emitter, "error", handler2, flags);
        }
      }
      function eventTargetAgnosticAddListener(emitter, name, listener, flags) {
        if (typeof emitter.on === "function") {
          if (flags.once) {
            emitter.once(name, listener);
          } else {
            emitter.on(name, listener);
          }
        } else if (typeof emitter.addEventListener === "function") {
          emitter.addEventListener(name, function wrapListener(arg) {
            if (flags.once) {
              emitter.removeEventListener(name, wrapListener);
            }
            listener(arg);
          });
        } else {
          throw new TypeError('The "emitter" argument must be of type EventEmitter. Received type ' + typeof emitter);
        }
      }
    }
  });

  // src/shared/names.ts
  function matchKey(name) {
    return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  function stripTokenSuffix(name) {
    return name.trim().replace(/\s+(?:#?\d+|\(\d+\)|[A-Z]\d*)$/, "").trim();
  }
  function nameCandidates(token) {
    const out = [];
    for (const raw of [token.label, token.name]) {
      const s = (raw ?? "").trim();
      if (!s) continue;
      out.push(s);
      const stripped = stripTokenSuffix(s);
      if (stripped && stripped !== s) out.push(stripped);
    }
    return [...new Set(out)];
  }

  // src/shared/turns.ts
  var EMPTY_COMBAT = { round: 0, turn: null, party: null, members: [], init: {}, held: [], tiebreak: {}, pending: [], downed: [], lair: false, twice: [] };
  var monsterId = (creature) => `m:${matchKey(creature)}`;
  var LAIR_ID = "x:lair";
  var tokenEntryId = (tokenId) => `t:${tokenId}`;
  var pcId = (name) => `p:${matchKey(name)}`;
  function monsterName(creature, n, siblings) {
    return siblings > 1 && n ? `${creature} ${n}` : creature;
  }
  function withoutNumber(label) {
    return label.replace(/\s+\d+$/, "");
  }
  function nextNumbers(used, count) {
    const taken = new Set(used);
    const out = [];
    for (let n = 1; out.length < count; n++) if (!taken.has(n)) out.push(n);
    return out;
  }
  function buildEntries(monsters, pcTokens, state) {
    const byId = /* @__PURE__ */ new Map();
    const held = new Set(state.held);
    const downed = new Set(state.downed ?? []);
    const twice = new Set(state.twice ?? []);
    const initOf = (...ids) => {
      for (const id of ids) if (typeof state.init[id] === "number") return state.init[id];
      return null;
    };
    const make = (id, kind, name, mod, group = id) => ({
      id,
      kind,
      name,
      group,
      mod,
      // Monsters fall back to their group's roll (how 0.2.0 stored it).
      init: initOf(id, group),
      held: held.has(id) || held.has(group),
      downed: downed.has(id),
      tie: typeof state.tiebreak?.[id] === "number" ? state.tiebreak[id] : void 0,
      tokens: []
    });
    const siblings = /* @__PURE__ */ new Map();
    for (const t of monsters) siblings.set(monsterId(t.creature), (siblings.get(monsterId(t.creature)) ?? 0) + 1);
    for (const t of monsters) {
      const group = monsterId(t.creature);
      const id = tokenEntryId(t.id);
      const entry = make(id, "monster", t.plate?.trim() || monsterName(t.creature, t.n, siblings.get(group)), t.mod, group);
      entry.tokens.push({ id: t.id, hp: t.hp, maxHp: t.maxHp, visible: t.visible });
      entry.shown = t.shown;
      byId.set(id, entry);
      if (twice.has(id)) {
        entry.init = 20;
        entry.fixed = true;
        const secondId = `${id}+2`;
        byId.set(secondId, {
          ...entry,
          id: secondId,
          name: `${entry.name} (2nd turn)`,
          group: secondId,
          init: 10,
          tie: typeof state.tiebreak?.[secondId] === "number" ? state.tiebreak[secondId] : void 0,
          repeat: id,
          tokens: entry.tokens
        });
      }
    }
    if (state.lair) {
      const id = LAIR_ID;
      const entry = make(id, "event", "Lair action", 0);
      entry.init = initOf(id) ?? 20;
      byId.set(id, entry);
    }
    for (const t of pcTokens) {
      const id = pcId(t.pc);
      const entry = byId.get(id) ?? make(id, "pc", t.pc, 0);
      entry.tokens.push({ id: t.id, visible: t.visible });
      byId.set(id, entry);
    }
    return [...byId.values()].sort(compareEntries);
  }
  var KIND_RANK = { monster: 0, pc: 1, event: 2 };
  function compareEntries(a, b) {
    if (a.init === null || b.init === null) {
      if (a.init !== b.init) return a.init === null ? 1 : -1;
    } else if (a.init !== b.init) return b.init - a.init;
    if (a.init !== null && (a.tie !== void 0 || b.tie !== void 0)) {
      if (a.tie === void 0) return 1;
      if (b.tie === void 0) return -1;
      if (a.tie !== b.tie) return a.tie - b.tie;
    }
    if (a.kind !== b.kind) return KIND_RANK[a.kind] - KIND_RANK[b.kind];
    if (a.mod !== b.mod) return b.mod - a.mod;
    return a.name.localeCompare(b.name, void 0, { numeric: true });
  }
  function moveInTie(entries2, state, id, dir) {
    const me = entries2.find((e) => e.id === id);
    if (!me || me.init === null) return null;
    const tied = entries2.filter((e) => e.init === me.init);
    const i = tied.findIndex((e) => e.id === id);
    const j = i + dir;
    if (j < 0 || j >= tied.length) return null;
    const order = tied.map((e) => e.id);
    [order[i], order[j]] = [order[j], order[i]];
    const tiebreak = { ...state.tiebreak ?? {} };
    order.forEach((tid, k) => tiebreak[tid] = k);
    return tiebreak;
  }
  function tiedWith(entries2, index, dir) {
    const me = entries2[index];
    const other = entries2[index + dir];
    return !!me && !!other && me.init !== null && me.init === other.init;
  }
  function acting(entries2) {
    return entries2.filter((e) => e.init !== null && !e.held);
  }
  function step(entries2, state, dir) {
    const order = acting(entries2);
    if (!order.length) return { turn: null, round: state.round };
    if (state.round === 0 || state.turn === null) return { turn: order[0].id, round: Math.max(1, state.round) };
    let idx = order.findIndex((e) => e.id === state.turn);
    if (idx === -1) {
      const all = entries2.findIndex((e) => e.id === state.turn);
      const after = all === -1 ? -1 : order.findIndex((e) => entries2.indexOf(e) > all);
      if (dir === 1) {
        if (after === -1) return { turn: order[0].id, round: state.round + 1 };
        return { turn: order[after].id, round: state.round };
      }
      idx = after === -1 ? order.length : after;
    }
    let next = idx + dir;
    let round = state.round;
    if (next >= order.length) {
      next = 0;
      round++;
    } else if (next < 0) {
      next = order.length - 1;
      round = Math.max(1, round - 1);
    }
    return { turn: order[next].id, round };
  }
  function rollMissing(entries2, init, d20) {
    const next = { ...init };
    const groupRoll = /* @__PURE__ */ new Map();
    const rolled = (e) => e.kind === "monster" && !e.fixed;
    for (const e of entries2) if (rolled(e) && e.init !== null && !groupRoll.has(e.group)) groupRoll.set(e.group, e.init);
    for (const e of entries2) {
      if (!rolled(e) || e.init !== null) continue;
      if (!groupRoll.has(e.group)) groupRoll.set(e.group, d20() + e.mod);
      next[e.id] = groupRoll.get(e.group);
    }
    return next;
  }
  function publicOrder(entries2, state) {
    return {
      round: state.round,
      entries: acting(entries2).filter((e) => e.kind !== "monster" || e.tokens.some((t) => t.visible)).map((e) => ({ name: e.kind === "monster" ? e.shown?.trim() || "Creature" : e.name, active: e.id === state.turn }))
    };
  }
  function rollD20(random = Math.random) {
    return 1 + Math.floor(random() * 20);
  }
  function rerollMonsters(entries2, state, d20) {
    const monsterIds = new Set(entries2.filter((e) => e.kind === "monster").flatMap((e) => [e.id, e.group]));
    entries2 = entries2.filter((e) => !e.repeat);
    const keep = (rec) => Object.fromEntries(Object.entries(rec).filter(([id]) => !monsterIds.has(id)));
    const cleared = entries2.map((e) => e.kind === "monster" && !e.fixed ? { ...e, init: null } : e);
    return { init: rollMissing(cleared, keep(state.init), d20), tiebreak: keep(state.tiebreak ?? {}) };
  }

  // src/shared/theatre.ts
  var EMPTY_THEATRE = { active: false, rev: 0, seq: 0, combatants: [], pcs: [], combat: { ...EMPTY_COMBAT } };
  function readTheatre(raw) {
    const t = raw && typeof raw === "object" ? raw : {};
    return renumber({
      active: t.active === true,
      rev: typeof t.rev === "number" ? t.rev : 0,
      seq: typeof t.seq === "number" ? t.seq : 0,
      combatants: Array.isArray(t.combatants) ? t.combatants.map(withoutOldDefault) : [],
      pcs: Array.isArray(t.pcs) ? t.pcs : [],
      combat: { ...EMPTY_COMBAT, ...t.combat ?? {} }
    });
  }
  function withoutOldDefault(c) {
    if (c.display === void 0 || c.n === void 0) return c;
    const { display, n, ...rest } = c;
    return /^Creature \d+$/.test(display) ? { ...rest, n } : { ...rest, display };
  }
  var shownName = (c) => c.display ?? (c.n ? `${c.creature} ${c.n}` : c.creature);
  function renumber(t) {
    const started = t.combat.round > 0;
    const given = new Set(t.combatants.flatMap((c) => c.display === void 0 ? [] : [c.display.toLowerCase()]));
    const numbers = /* @__PURE__ */ new Map();
    for (const creature of new Set(t.combatants.map((c) => c.creature))) {
      const unnamed = t.combatants.filter((c) => c.creature === creature && c.display === void 0);
      const kept = started ? unnamed.filter((c) => c.n) : [];
      for (const c of kept) numbers.set(c.id, c.n);
      const fresh = unnamed.filter((c) => !kept.includes(c));
      if (unnamed.length === 1 && !given.has(creature.toLowerCase())) continue;
      const used = kept.map((c) => c.n);
      for (const name of given) {
        const n = name.startsWith(`${creature.toLowerCase()} `) ? Number(name.slice(creature.length + 1)) : NaN;
        if (Number.isInteger(n)) used.push(n);
      }
      const next = nextNumbers(used, fresh.length);
      fresh.forEach((c, i) => numbers.set(c.id, next[i]));
    }
    return {
      ...t,
      combatants: t.combatants.map(({ n: _, ...c }) => {
        const n = numbers.get(c.id);
        return n === void 0 ? c : { ...c, n };
      })
    };
  }
  function numbered(taken, base, from) {
    for (let k = from; ; k++) {
      const name = `${base} ${k}`;
      if (!taken.has(name.toLowerCase())) return name;
    }
  }
  function addCombatants(t, creature, count) {
    const added = Array.from({ length: count }, (_, i) => {
      const c = { id: `c${t.seq + i + 1}`, creature: creature.name, hp: creature.hp, maxHp: creature.maxHp, mod: creature.init };
      if (creature.ac !== void 0 && creature.ac !== null) c.ac = creature.ac;
      return c;
    });
    return renumber({ ...t, seq: t.seq + count, combatants: [...t.combatants, ...added] });
  }
  function addPcs(t, names) {
    const have = new Set(t.pcs.map(matchKey));
    const fresh = names.filter((n) => {
      const key = matchKey(n);
      if (!key || have.has(key)) return false;
      have.add(key);
      return true;
    });
    return fresh.length ? { ...t, pcs: [...t.pcs, ...fresh] } : t;
  }
  function removeEntry(t, entryId, entries2) {
    const combat = { ...t.combat };
    if (combat.turn === entryId) {
      const order = acting(entries2);
      const at = order.findIndex((e) => e.id === entryId);
      combat.turn = at > 0 ? order[at - 1].id : null;
    }
    const without = (rec) => Object.fromEntries(Object.entries(rec ?? {}).filter(([id]) => id !== entryId));
    combat.init = without(combat.init);
    combat.tiebreak = without(combat.tiebreak);
    combat.held = combat.held.filter((id) => id !== entryId);
    combat.pending = (combat.pending ?? []).filter((id) => id !== entryId);
    combat.downed = (combat.downed ?? []).filter((id) => id !== entryId);
    combat.twice = (combat.twice ?? []).filter((id) => id !== entryId);
    return renumber({
      ...t,
      combatants: t.combatants.filter((c) => tokenEntryId(c.id) !== entryId),
      pcs: t.pcs.filter((n) => pcId(n) !== entryId),
      combat
    });
  }
  function updateCombatant(t, entryId, change) {
    return { ...t, combatants: t.combatants.map((c) => tokenEntryId(c.id) === entryId ? { ...c, ...change } : c) };
  }
  function renameCombatant(t, entryId, name) {
    const wanted = name.trim();
    const others = t.combatants.filter((c) => tokenEntryId(c.id) !== entryId);
    const inUse = t.combat.round > 0 ? others : others.filter((c) => c.display !== void 0);
    const taken = new Set(inUse.map((c) => shownName(c).toLowerCase()));
    return renumber({
      ...t,
      combatants: t.combatants.map((c) => {
        if (tokenEntryId(c.id) !== entryId || wanted === shownName(c)) return c;
        const { display: _, n: __, ...rest } = c;
        return wanted ? { ...rest, display: taken.has(wanted.toLowerCase()) ? numbered(taken, wanted, 2) : wanted } : rest;
      })
    });
  }
  function clearTheatre(t) {
    return { ...t, combatants: [], pcs: [], combat: { ...EMPTY_COMBAT, party: t.combat.party, members: t.combat.members } };
  }
  function combatForMap(c, idMap) {
    const move2 = (id) => id.startsWith("t:") ? idMap.get(id) ?? null : id;
    const list = (ids) => (ids ?? []).map(move2).filter((id) => id !== null);
    const rec = (r) => Object.fromEntries(Object.entries(r ?? {}).flatMap(([id, v]) => {
      const to = move2(id);
      return to === null ? [] : [[to, v]];
    }));
    const held = list(c.held);
    const downed = list(c.downed);
    const pending = new Set(list(c.pending));
    for (const id of held) if (id.startsWith("t:") && !downed.includes(id)) pending.add(id);
    return {
      ...c,
      turn: c.turn === null ? null : move2(c.turn),
      init: rec(c.init),
      tiebreak: rec(c.tiebreak),
      held,
      downed,
      pending: [...pending],
      twice: list(c.twice)
    };
  }
  function theatreTokens(t) {
    return {
      monsters: t.combatants.map((c) => ({ id: c.id, creature: c.creature, n: c.n, mod: c.mod, hp: c.hp, maxHp: c.maxHp, visible: true, shown: shownName(c), plate: shownName(c) })),
      pcs: t.pcs.map((pc) => ({ id: `theatre:${matchKey(pc)}`, pc, visible: true }))
    };
  }
  function theatreOrder(t) {
    if (t.combat.round <= 0) return { active: t.active, round: 0, entries: [] };
    const { monsters, pcs } = theatreTokens(t);
    return { active: t.active, ...publicOrder(buildEntries(monsters, pcs, t.combat), t.combat) };
  }

  // node_modules/@owlbear-rodeo/sdk/lib/api/PlayerApi.js
  var __awaiter = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var PlayerApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    get id() {
      if (!this.messageBus.userId) {
        throw Error("Unable to get user ID: not ready");
      }
      return this.messageBus.userId;
    }
    getSelection() {
      return __awaiter(this, void 0, void 0, function* () {
        const { selection } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_SELECTION", {});
        return selection;
      });
    }
    select(items, replace) {
      return __awaiter(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_PLAYER_SELECT", { items, replace });
      });
    }
    deselect(items) {
      return __awaiter(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_PLAYER_DESELECT", { items });
      });
    }
    getName() {
      return __awaiter(this, void 0, void 0, function* () {
        const { name } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_NAME", {});
        return name;
      });
    }
    setName(name) {
      return __awaiter(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_PLAYER_SET_NAME", { name });
      });
    }
    getColor() {
      return __awaiter(this, void 0, void 0, function* () {
        const { color } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_COLOR", {});
        return color;
      });
    }
    setColor(color) {
      return __awaiter(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_PLAYER_SET_COLOR", { color });
      });
    }
    getSyncView() {
      return __awaiter(this, void 0, void 0, function* () {
        const { syncView } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_SYNC_VIEW", {});
        return syncView;
      });
    }
    setSyncView(syncView) {
      return __awaiter(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_PLAYER_SET_SYNC_VIEW", { syncView });
      });
    }
    getId() {
      return __awaiter(this, void 0, void 0, function* () {
        const { id } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_ID", {});
        return id;
      });
    }
    getRole() {
      return __awaiter(this, void 0, void 0, function* () {
        const { role } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_ROLE", {});
        return role;
      });
    }
    getMetadata() {
      return __awaiter(this, void 0, void 0, function* () {
        const { metadata } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_METADATA", {});
        return metadata;
      });
    }
    setMetadata(update) {
      return __awaiter(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_PLAYER_SET_METADATA", { update });
      });
    }
    hasPermission(permission) {
      return __awaiter(this, void 0, void 0, function* () {
        const role = yield this.getRole();
        if (role === "GM") {
          return true;
        }
        const { permissions } = yield this.messageBus.sendAsync("OBR_ROOM_GET_PERMISSIONS", {});
        return permissions.indexOf(permission) > -1;
      });
    }
    getConnectionId() {
      return __awaiter(this, void 0, void 0, function* () {
        const { connectionId } = yield this.messageBus.sendAsync("OBR_PLAYER_GET_CONNECTION_ID", {});
        return connectionId;
      });
    }
    onChange(callback) {
      const handleChange = (data) => {
        callback(data.player);
      };
      this.messageBus.send("OBR_PLAYER_SUBSCRIBE", {});
      this.messageBus.on("OBR_PLAYER_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_PLAYER_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_PLAYER_EVENT_CHANGE", handleChange);
      };
    }
  };
  var PlayerApi_default = PlayerApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/ViewportApi.js
  var __awaiter2 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var ViewportApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    reset() {
      return __awaiter2(this, void 0, void 0, function* () {
        const { transform } = yield this.messageBus.sendAsync("OBR_VIEWPORT_RESET", {});
        return transform;
      });
    }
    animateTo(transform) {
      return __awaiter2(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_VIEWPORT_ANIMATE_TO", { transform });
      });
    }
    animateToBounds(bounds) {
      return __awaiter2(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_VIEWPORT_ANIMATE_TO_BOUNDS", {
          bounds
        });
      });
    }
    getPosition() {
      return __awaiter2(this, void 0, void 0, function* () {
        const { position } = yield this.messageBus.sendAsync("OBR_VIEWPORT_GET_POSITION", {});
        return position;
      });
    }
    setPosition(position) {
      return __awaiter2(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_VIEWPORT_SET_POSITION", { position });
      });
    }
    getScale() {
      return __awaiter2(this, void 0, void 0, function* () {
        const { scale } = yield this.messageBus.sendAsync("OBR_VIEWPORT_GET_SCALE", {});
        return scale;
      });
    }
    setScale(scale) {
      return __awaiter2(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_VIEWPORT_SET_SCALE", { scale });
      });
    }
    getWidth() {
      return __awaiter2(this, void 0, void 0, function* () {
        const { width } = yield this.messageBus.sendAsync("OBR_VIEWPORT_GET_WIDTH", {});
        return width;
      });
    }
    getHeight() {
      return __awaiter2(this, void 0, void 0, function* () {
        const { height } = yield this.messageBus.sendAsync("OBR_VIEWPORT_GET_HEIGHT", {});
        return height;
      });
    }
    transformPoint(point) {
      return __awaiter2(this, void 0, void 0, function* () {
        const { point: transformed } = yield this.messageBus.sendAsync("OBR_VIEWPORT_TRANSFORM_POINT", { point });
        return transformed;
      });
    }
    inverseTransformPoint(point) {
      return __awaiter2(this, void 0, void 0, function* () {
        const { point: transformed } = yield this.messageBus.sendAsync("OBR_VIEWPORT_INVERSE_TRANSFORM_POINT", { point });
        return transformed;
      });
    }
  };
  var ViewportApi_default = ViewportApi;

  // node_modules/@owlbear-rodeo/sdk/lib/messages/Message.js
  function isMessage(message) {
    return typeof message.id === "string";
  }

  // node_modules/@owlbear-rodeo/sdk/lib/messages/MessageBus.js
  var import_events = __toESM(require_events());

  // node_modules/uuid/dist/esm-browser/rng.js
  var getRandomValues;
  var rnds8 = new Uint8Array(16);
  function rng() {
    if (!getRandomValues) {
      getRandomValues = typeof crypto !== "undefined" && crypto.getRandomValues && crypto.getRandomValues.bind(crypto);
      if (!getRandomValues) {
        throw new Error("crypto.getRandomValues() not supported. See https://github.com/uuidjs/uuid#getrandomvalues-not-supported");
      }
    }
    return getRandomValues(rnds8);
  }

  // node_modules/uuid/dist/esm-browser/stringify.js
  var byteToHex = [];
  for (let i = 0; i < 256; ++i) {
    byteToHex.push((i + 256).toString(16).slice(1));
  }
  function unsafeStringify(arr, offset = 0) {
    return byteToHex[arr[offset + 0]] + byteToHex[arr[offset + 1]] + byteToHex[arr[offset + 2]] + byteToHex[arr[offset + 3]] + "-" + byteToHex[arr[offset + 4]] + byteToHex[arr[offset + 5]] + "-" + byteToHex[arr[offset + 6]] + byteToHex[arr[offset + 7]] + "-" + byteToHex[arr[offset + 8]] + byteToHex[arr[offset + 9]] + "-" + byteToHex[arr[offset + 10]] + byteToHex[arr[offset + 11]] + byteToHex[arr[offset + 12]] + byteToHex[arr[offset + 13]] + byteToHex[arr[offset + 14]] + byteToHex[arr[offset + 15]];
  }

  // node_modules/uuid/dist/esm-browser/native.js
  var randomUUID = typeof crypto !== "undefined" && crypto.randomUUID && crypto.randomUUID.bind(crypto);
  var native_default = {
    randomUUID
  };

  // node_modules/uuid/dist/esm-browser/v4.js
  function v4(options, buf, offset) {
    if (native_default.randomUUID && !buf && !options) {
      return native_default.randomUUID();
    }
    options = options || {};
    const rnds = options.random || (options.rng || rng)();
    rnds[6] = rnds[6] & 15 | 64;
    rnds[8] = rnds[8] & 63 | 128;
    if (buf) {
      offset = offset || 0;
      for (let i = 0; i < 16; ++i) {
        buf[offset + i] = rnds[i];
      }
      return buf;
    }
    return unsafeStringify(rnds);
  }
  var v4_default = v4;

  // node_modules/@owlbear-rodeo/sdk/lib/messages/MessageBus.js
  var MessageBus = class extends import_events.EventEmitter {
    constructor(origin, roomId) {
      super();
      this.ready = false;
      this.userId = null;
      this.ref = null;
      this.handleMessage = (event) => {
        const message = event.data;
        if (event.origin === this.targetOrigin && isMessage(message)) {
          if (message.id === "OBR_READY") {
            this.ready = true;
            const data = message.data;
            this.ref = data.ref;
            this.userId = data.userId;
          }
          this.emit(message.id, message.data);
        }
      };
      this.send = (id, data, nonce) => {
        var _a;
        if (!this.ref) {
          throw Error("Unable to send message: not ready");
        }
        (_a = window.parent) === null || _a === void 0 ? void 0 : _a.postMessage({
          id,
          data,
          ref: this.ref,
          nonce
        }, this.targetOrigin);
      };
      this.sendAsync = (id, data, timeout = 5e3) => {
        const nonce = `_${v4_default()}`;
        this.send(id, data, nonce);
        return Promise.race([
          new Promise((resolve, reject) => {
            const self = this;
            function onResponse(value) {
              self.off(`${id}_RESPONSE${nonce}`, onResponse);
              self.off(`${id}_ERROR${nonce}`, onError);
              resolve(value);
            }
            function onError(error) {
              self.off(`${id}_RESPONSE${nonce}`, onResponse);
              self.off(`${id}_ERROR${nonce}`, onError);
              reject(error);
            }
            this.on(`${id}_RESPONSE${nonce}`, onResponse);
            this.on(`${id}_ERROR${nonce}`, onError);
          }),
          ...timeout > 0 ? [
            new Promise((_, reject) => window.setTimeout(() => reject(new Error(`Message ${id} took longer than ${timeout}ms to get a result`)), timeout))
          ] : []
        ]);
      };
      this.roomId = roomId;
      this.targetOrigin = origin;
      window.addEventListener("message", this.handleMessage);
      this.setMaxListeners(100);
    }
    destroy() {
      window.removeEventListener("message", this.handleMessage);
    }
  };
  var MessageBus_default = MessageBus;

  // node_modules/@owlbear-rodeo/sdk/lib/api/NotificationApi.js
  var __awaiter3 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var NotificationApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    show(message, variant) {
      return __awaiter3(this, void 0, void 0, function* () {
        const { id } = yield this.messageBus.sendAsync("OBR_NOTIFICATION_SHOW", { message, variant });
        return id;
      });
    }
    close(id) {
      return __awaiter3(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_NOTIFICATION_CLOSE", { id });
      });
    }
  };
  var NotificationApi_default = NotificationApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/scene/SceneFogApi.js
  var __awaiter4 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var SceneFogApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    getColor() {
      return __awaiter4(this, void 0, void 0, function* () {
        const { color } = yield this.messageBus.sendAsync("OBR_SCENE_FOG_GET_COLOR", {});
        return color;
      });
    }
    setColor(color) {
      return __awaiter4(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_FOG_SET_COLOR", { color });
      });
    }
    getStrokeWidth() {
      return __awaiter4(this, void 0, void 0, function* () {
        const { strokeWidth } = yield this.messageBus.sendAsync("OBR_SCENE_FOG_GET_STROKE_WIDTH", {});
        return strokeWidth;
      });
    }
    setStrokeWidth(strokeWidth) {
      return __awaiter4(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_FOG_SET_STROKE_WIDTH", {
          strokeWidth
        });
      });
    }
    getFilled() {
      return __awaiter4(this, void 0, void 0, function* () {
        const { filled } = yield this.messageBus.sendAsync("OBR_SCENE_FOG_GET_FILLED", {});
        return filled;
      });
    }
    setFilled(filled) {
      return __awaiter4(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_FOG_SET_FILLED", { filled });
      });
    }
    onChange(callback) {
      const handleChange = (data) => {
        callback(data.fog);
      };
      this.messageBus.send("OBR_SCENE_FOG_SUBSCRIBE", {});
      this.messageBus.on("OBR_SCENE_FOG_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_SCENE_FOG_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_SCENE_FOG_EVENT_CHANGE", handleChange);
      };
    }
  };
  var SceneFogApi_default = SceneFogApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/scene/SceneGridApi.js
  var __awaiter5 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var SceneGridApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    getDpi() {
      return __awaiter5(this, void 0, void 0, function* () {
        const { dpi } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_DPI", {});
        return dpi;
      });
    }
    getScale() {
      return __awaiter5(this, void 0, void 0, function* () {
        const scale = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_SCALE", {});
        return scale;
      });
    }
    setScale(scale) {
      return __awaiter5(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_GRID_SET_SCALE", { scale });
      });
    }
    getColor() {
      return __awaiter5(this, void 0, void 0, function* () {
        const { color } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_COLOR", {});
        return color;
      });
    }
    setColor(color) {
      return __awaiter5(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_GRID_SET_COLOR", { color });
      });
    }
    getOpacity() {
      return __awaiter5(this, void 0, void 0, function* () {
        const { opacity } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_OPACITY", {});
        return opacity;
      });
    }
    setOpacity(opacity) {
      return __awaiter5(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_GRID_SET_OPACITY", { opacity });
      });
    }
    getType() {
      return __awaiter5(this, void 0, void 0, function* () {
        const { type } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_TYPE", {});
        return type;
      });
    }
    setType(type) {
      return __awaiter5(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_GRID_SET_TYPE", { type });
      });
    }
    getLineType() {
      return __awaiter5(this, void 0, void 0, function* () {
        const { lineType } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_LINE_TYPE", {});
        return lineType;
      });
    }
    setLineType(lineType) {
      return __awaiter5(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_GRID_SET_LINE_TYPE", {
          lineType
        });
      });
    }
    getMeasurement() {
      return __awaiter5(this, void 0, void 0, function* () {
        const { measurement } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_MEASUREMENT", {});
        return measurement;
      });
    }
    setMeasurement(measurement) {
      return __awaiter5(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_GRID_SET_MEASUREMENT", {
          measurement
        });
      });
    }
    getLineWidth() {
      return __awaiter5(this, void 0, void 0, function* () {
        const { lineWidth } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_LINE_WIDTH", {});
        return lineWidth;
      });
    }
    setLineWidth(lineWidth) {
      return __awaiter5(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_GRID_SET_LINE_WIDTH", {
          lineWidth
        });
      });
    }
    snapPosition(position, snappingSensitivity, useCorners, useCenter) {
      return __awaiter5(this, void 0, void 0, function* () {
        const { position: snapped } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_SNAP_POSITION", {
          position,
          snappingSensitivity,
          useCorners,
          useCenter
        });
        return snapped;
      });
    }
    getDistance(from, to) {
      return __awaiter5(this, void 0, void 0, function* () {
        const { distance } = yield this.messageBus.sendAsync("OBR_SCENE_GRID_GET_DISTANCE", { from, to });
        return distance;
      });
    }
    onChange(callback) {
      const handleChange = (data) => {
        callback(data.grid);
      };
      this.messageBus.send("OBR_SCENE_GRID_SUBSCRIBE", {});
      this.messageBus.on("OBR_SCENE_GRID_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_SCENE_GRID_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_SCENE_GRID_EVENT_CHANGE", handleChange);
      };
    }
  };
  var SceneGridApi_default = SceneGridApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/scene/SceneHistoryApi.js
  var __awaiter6 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var SceneHistoryApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    undo() {
      return __awaiter6(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_HISTORY_UNDO", {});
      });
    }
    redo() {
      return __awaiter6(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_HISTORY_REDO", {});
      });
    }
    canUndo() {
      return __awaiter6(this, void 0, void 0, function* () {
        const { canUndo } = yield this.messageBus.sendAsync("OBR_SCENE_HISTORY_CAN_UNDO", {});
        return canUndo;
      });
    }
    canRedo() {
      return __awaiter6(this, void 0, void 0, function* () {
        const { canRedo } = yield this.messageBus.sendAsync("OBR_SCENE_HISTORY_CAN_REDO", {});
        return canRedo;
      });
    }
  };
  var SceneHistoryApi_default = SceneHistoryApi;

  // node_modules/immer/dist/immer.mjs
  var NOTHING = Symbol.for("immer-nothing");
  var DRAFTABLE = Symbol.for("immer-draftable");
  var DRAFT_STATE = Symbol.for("immer-state");
  var errors = true ? [
    // All error codes, starting by 0:
    function(plugin) {
      return `The plugin for '${plugin}' has not been loaded into Immer. To enable the plugin, import and call \`enable${plugin}()\` when initializing your application.`;
    },
    function(thing) {
      return `produce can only be called on things that are draftable: plain objects, arrays, Map, Set or classes that are marked with '[immerable]: true'. Got '${thing}'`;
    },
    "This object has been frozen and should not be mutated",
    function(data) {
      return "Cannot use a proxy that has been revoked. Did you pass an object from inside an immer function to an async process? " + data;
    },
    "An immer producer returned a new value *and* modified its draft. Either return a new value *or* modify the draft.",
    "Immer forbids circular references",
    "The first or second argument to `produce` must be a function",
    "The third argument to `produce` must be a function or undefined",
    "First argument to `createDraft` must be a plain object, an array, or an immerable object",
    "First argument to `finishDraft` must be a draft returned by `createDraft`",
    function(thing) {
      return `'current' expects a draft, got: ${thing}`;
    },
    "Object.defineProperty() cannot be used on an Immer draft",
    "Object.setPrototypeOf() cannot be used on an Immer draft",
    "Immer only supports deleting array indices",
    "Immer only supports setting array indices and the 'length' property",
    function(thing) {
      return `'original' expects a draft, got: ${thing}`;
    }
    // Note: if more errors are added, the errorOffset in Patches.ts should be increased
    // See Patches.ts for additional errors
  ] : [];
  function die(error, ...args) {
    if (true) {
      const e = errors[error];
      const msg = typeof e === "function" ? e.apply(null, args) : e;
      throw new Error(`[Immer] ${msg}`);
    }
    throw new Error(
      `[Immer] minified error nr: ${error}. Full error at: https://bit.ly/3cXEKWf`
    );
  }
  var getPrototypeOf = Object.getPrototypeOf;
  function isDraft(value) {
    return !!value && !!value[DRAFT_STATE];
  }
  function isDraftable(value) {
    if (!value)
      return false;
    return isPlainObject(value) || Array.isArray(value) || !!value[DRAFTABLE] || !!value.constructor?.[DRAFTABLE] || isMap(value) || isSet(value);
  }
  var objectCtorString = Object.prototype.constructor.toString();
  var cachedCtorStrings = /* @__PURE__ */ new WeakMap();
  function isPlainObject(value) {
    if (!value || typeof value !== "object")
      return false;
    const proto = Object.getPrototypeOf(value);
    if (proto === null || proto === Object.prototype)
      return true;
    const Ctor = Object.hasOwnProperty.call(proto, "constructor") && proto.constructor;
    if (Ctor === Object)
      return true;
    if (typeof Ctor !== "function")
      return false;
    let ctorString = cachedCtorStrings.get(Ctor);
    if (ctorString === void 0) {
      ctorString = Function.toString.call(Ctor);
      cachedCtorStrings.set(Ctor, ctorString);
    }
    return ctorString === objectCtorString;
  }
  function each(obj, iter, strict = true) {
    if (getArchtype(obj) === 0) {
      const keys = strict ? Reflect.ownKeys(obj) : Object.keys(obj);
      keys.forEach((key) => {
        iter(key, obj[key], obj);
      });
    } else {
      obj.forEach((entry, index) => iter(index, entry, obj));
    }
  }
  function getArchtype(thing) {
    const state = thing[DRAFT_STATE];
    return state ? state.type_ : Array.isArray(thing) ? 1 : isMap(thing) ? 2 : isSet(thing) ? 3 : 0;
  }
  function has(thing, prop) {
    return getArchtype(thing) === 2 ? thing.has(prop) : Object.prototype.hasOwnProperty.call(thing, prop);
  }
  function get(thing, prop) {
    return getArchtype(thing) === 2 ? thing.get(prop) : thing[prop];
  }
  function set(thing, propOrOldValue, value) {
    const t = getArchtype(thing);
    if (t === 2)
      thing.set(propOrOldValue, value);
    else if (t === 3) {
      thing.add(value);
    } else
      thing[propOrOldValue] = value;
  }
  function is(x, y) {
    if (x === y) {
      return x !== 0 || 1 / x === 1 / y;
    } else {
      return x !== x && y !== y;
    }
  }
  function isMap(target) {
    return target instanceof Map;
  }
  function isSet(target) {
    return target instanceof Set;
  }
  function latest(state) {
    return state.copy_ || state.base_;
  }
  function shallowCopy(base, strict) {
    if (isMap(base)) {
      return new Map(base);
    }
    if (isSet(base)) {
      return new Set(base);
    }
    if (Array.isArray(base))
      return Array.prototype.slice.call(base);
    const isPlain = isPlainObject(base);
    if (strict === true || strict === "class_only" && !isPlain) {
      const descriptors = Object.getOwnPropertyDescriptors(base);
      delete descriptors[DRAFT_STATE];
      let keys = Reflect.ownKeys(descriptors);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const desc = descriptors[key];
        if (desc.writable === false) {
          desc.writable = true;
          desc.configurable = true;
        }
        if (desc.get || desc.set)
          descriptors[key] = {
            configurable: true,
            writable: true,
            // could live with !!desc.set as well here...
            enumerable: desc.enumerable,
            value: base[key]
          };
      }
      return Object.create(getPrototypeOf(base), descriptors);
    } else {
      const proto = getPrototypeOf(base);
      if (proto !== null && isPlain) {
        return { ...base };
      }
      const obj = Object.create(proto);
      return Object.assign(obj, base);
    }
  }
  function freeze(obj, deep = false) {
    if (isFrozen(obj) || isDraft(obj) || !isDraftable(obj))
      return obj;
    if (getArchtype(obj) > 1) {
      Object.defineProperties(obj, {
        set: dontMutateMethodOverride,
        add: dontMutateMethodOverride,
        clear: dontMutateMethodOverride,
        delete: dontMutateMethodOverride
      });
    }
    Object.freeze(obj);
    if (deep)
      Object.values(obj).forEach((value) => freeze(value, true));
    return obj;
  }
  function dontMutateFrozenCollections() {
    die(2);
  }
  var dontMutateMethodOverride = {
    value: dontMutateFrozenCollections
  };
  function isFrozen(obj) {
    if (obj === null || typeof obj !== "object")
      return true;
    return Object.isFrozen(obj);
  }
  var plugins = {};
  function getPlugin(pluginKey) {
    const plugin = plugins[pluginKey];
    if (!plugin) {
      die(0, pluginKey);
    }
    return plugin;
  }
  function loadPlugin(pluginKey, implementation) {
    if (!plugins[pluginKey])
      plugins[pluginKey] = implementation;
  }
  var currentScope;
  function getCurrentScope() {
    return currentScope;
  }
  function createScope(parent_, immer_) {
    return {
      drafts_: [],
      parent_,
      immer_,
      // Whenever the modified draft contains a draft from another scope, we
      // need to prevent auto-freezing so the unowned draft can be finalized.
      canAutoFreeze_: true,
      unfinalizedDrafts_: 0
    };
  }
  function usePatchesInScope(scope, patchListener) {
    if (patchListener) {
      getPlugin("Patches");
      scope.patches_ = [];
      scope.inversePatches_ = [];
      scope.patchListener_ = patchListener;
    }
  }
  function revokeScope(scope) {
    leaveScope(scope);
    scope.drafts_.forEach(revokeDraft);
    scope.drafts_ = null;
  }
  function leaveScope(scope) {
    if (scope === currentScope) {
      currentScope = scope.parent_;
    }
  }
  function enterScope(immer2) {
    return currentScope = createScope(currentScope, immer2);
  }
  function revokeDraft(draft) {
    const state = draft[DRAFT_STATE];
    if (state.type_ === 0 || state.type_ === 1)
      state.revoke_();
    else
      state.revoked_ = true;
  }
  function processResult(result, scope) {
    scope.unfinalizedDrafts_ = scope.drafts_.length;
    const baseDraft = scope.drafts_[0];
    const isReplaced = result !== void 0 && result !== baseDraft;
    if (isReplaced) {
      if (baseDraft[DRAFT_STATE].modified_) {
        revokeScope(scope);
        die(4);
      }
      if (isDraftable(result)) {
        result = finalize(scope, result);
        if (!scope.parent_)
          maybeFreeze(scope, result);
      }
      if (scope.patches_) {
        getPlugin("Patches").generateReplacementPatches_(
          baseDraft[DRAFT_STATE].base_,
          result,
          scope.patches_,
          scope.inversePatches_
        );
      }
    } else {
      result = finalize(scope, baseDraft, []);
    }
    revokeScope(scope);
    if (scope.patches_) {
      scope.patchListener_(scope.patches_, scope.inversePatches_);
    }
    return result !== NOTHING ? result : void 0;
  }
  function finalize(rootScope, value, path) {
    if (isFrozen(value))
      return value;
    const useStrictIteration = rootScope.immer_.shouldUseStrictIteration();
    const state = value[DRAFT_STATE];
    if (!state) {
      each(
        value,
        (key, childValue) => finalizeProperty(rootScope, state, value, key, childValue, path),
        useStrictIteration
      );
      return value;
    }
    if (state.scope_ !== rootScope)
      return value;
    if (!state.modified_) {
      maybeFreeze(rootScope, state.base_, true);
      return state.base_;
    }
    if (!state.finalized_) {
      state.finalized_ = true;
      state.scope_.unfinalizedDrafts_--;
      const result = state.copy_;
      let resultEach = result;
      let isSet2 = false;
      if (state.type_ === 3) {
        resultEach = new Set(result);
        result.clear();
        isSet2 = true;
      }
      each(
        resultEach,
        (key, childValue) => finalizeProperty(
          rootScope,
          state,
          result,
          key,
          childValue,
          path,
          isSet2
        ),
        useStrictIteration
      );
      maybeFreeze(rootScope, result, false);
      if (path && rootScope.patches_) {
        getPlugin("Patches").generatePatches_(
          state,
          path,
          rootScope.patches_,
          rootScope.inversePatches_
        );
      }
    }
    return state.copy_;
  }
  function finalizeProperty(rootScope, parentState, targetObject, prop, childValue, rootPath, targetIsSet) {
    if (childValue == null) {
      return;
    }
    if (typeof childValue !== "object" && !targetIsSet) {
      return;
    }
    const childIsFrozen = isFrozen(childValue);
    if (childIsFrozen && !targetIsSet) {
      return;
    }
    if (childValue === targetObject)
      die(5);
    if (isDraft(childValue)) {
      const path = rootPath && parentState && parentState.type_ !== 3 && // Set objects are atomic since they have no keys.
      !has(parentState.assigned_, prop) ? rootPath.concat(prop) : void 0;
      const res = finalize(rootScope, childValue, path);
      set(targetObject, prop, res);
      if (isDraft(res)) {
        rootScope.canAutoFreeze_ = false;
      } else
        return;
    } else if (targetIsSet) {
      targetObject.add(childValue);
    }
    if (isDraftable(childValue) && !childIsFrozen) {
      if (!rootScope.immer_.autoFreeze_ && rootScope.unfinalizedDrafts_ < 1) {
        return;
      }
      if (parentState && parentState.base_ && parentState.base_[prop] === childValue && childIsFrozen) {
        return;
      }
      finalize(rootScope, childValue);
      if ((!parentState || !parentState.scope_.parent_) && typeof prop !== "symbol" && (isMap(targetObject) ? targetObject.has(prop) : Object.prototype.propertyIsEnumerable.call(targetObject, prop)))
        maybeFreeze(rootScope, childValue);
    }
  }
  function maybeFreeze(scope, value, deep = false) {
    if (!scope.parent_ && scope.immer_.autoFreeze_ && scope.canAutoFreeze_) {
      freeze(value, deep);
    }
  }
  function createProxyProxy(base, parent) {
    const isArray = Array.isArray(base);
    const state = {
      type_: isArray ? 1 : 0,
      // Track which produce call this is associated with.
      scope_: parent ? parent.scope_ : getCurrentScope(),
      // True for both shallow and deep changes.
      modified_: false,
      // Used during finalization.
      finalized_: false,
      // Track which properties have been assigned (true) or deleted (false).
      assigned_: {},
      // The parent draft state.
      parent_: parent,
      // The base state.
      base_: base,
      // The base proxy.
      draft_: null,
      // set below
      // The base copy with any updated values.
      copy_: null,
      // Called by the `produce` function.
      revoke_: null,
      isManual_: false
    };
    let target = state;
    let traps = objectTraps;
    if (isArray) {
      target = [state];
      traps = arrayTraps;
    }
    const { revoke, proxy } = Proxy.revocable(target, traps);
    state.draft_ = proxy;
    state.revoke_ = revoke;
    return proxy;
  }
  var objectTraps = {
    get(state, prop) {
      if (prop === DRAFT_STATE)
        return state;
      const source = latest(state);
      if (!has(source, prop)) {
        return readPropFromProto(state, source, prop);
      }
      const value = source[prop];
      if (state.finalized_ || !isDraftable(value)) {
        return value;
      }
      if (value === peek(state.base_, prop)) {
        prepareCopy(state);
        return state.copy_[prop] = createProxy(value, state);
      }
      return value;
    },
    has(state, prop) {
      return prop in latest(state);
    },
    ownKeys(state) {
      return Reflect.ownKeys(latest(state));
    },
    set(state, prop, value) {
      const desc = getDescriptorFromProto(latest(state), prop);
      if (desc?.set) {
        desc.set.call(state.draft_, value);
        return true;
      }
      if (!state.modified_) {
        const current2 = peek(latest(state), prop);
        const currentState = current2?.[DRAFT_STATE];
        if (currentState && currentState.base_ === value) {
          state.copy_[prop] = value;
          state.assigned_[prop] = false;
          return true;
        }
        if (is(value, current2) && (value !== void 0 || has(state.base_, prop)))
          return true;
        prepareCopy(state);
        markChanged(state);
      }
      if (state.copy_[prop] === value && // special case: handle new props with value 'undefined'
      (value !== void 0 || prop in state.copy_) || // special case: NaN
      Number.isNaN(value) && Number.isNaN(state.copy_[prop]))
        return true;
      state.copy_[prop] = value;
      state.assigned_[prop] = true;
      return true;
    },
    deleteProperty(state, prop) {
      if (peek(state.base_, prop) !== void 0 || prop in state.base_) {
        state.assigned_[prop] = false;
        prepareCopy(state);
        markChanged(state);
      } else {
        delete state.assigned_[prop];
      }
      if (state.copy_) {
        delete state.copy_[prop];
      }
      return true;
    },
    // Note: We never coerce `desc.value` into an Immer draft, because we can't make
    // the same guarantee in ES5 mode.
    getOwnPropertyDescriptor(state, prop) {
      const owner = latest(state);
      const desc = Reflect.getOwnPropertyDescriptor(owner, prop);
      if (!desc)
        return desc;
      return {
        writable: true,
        configurable: state.type_ !== 1 || prop !== "length",
        enumerable: desc.enumerable,
        value: owner[prop]
      };
    },
    defineProperty() {
      die(11);
    },
    getPrototypeOf(state) {
      return getPrototypeOf(state.base_);
    },
    setPrototypeOf() {
      die(12);
    }
  };
  var arrayTraps = {};
  each(objectTraps, (key, fn) => {
    arrayTraps[key] = function() {
      arguments[0] = arguments[0][0];
      return fn.apply(this, arguments);
    };
  });
  arrayTraps.deleteProperty = function(state, prop) {
    if (isNaN(parseInt(prop)))
      die(13);
    return arrayTraps.set.call(this, state, prop, void 0);
  };
  arrayTraps.set = function(state, prop, value) {
    if (prop !== "length" && isNaN(parseInt(prop)))
      die(14);
    return objectTraps.set.call(this, state[0], prop, value, state[0]);
  };
  function peek(draft, prop) {
    const state = draft[DRAFT_STATE];
    const source = state ? latest(state) : draft;
    return source[prop];
  }
  function readPropFromProto(state, source, prop) {
    const desc = getDescriptorFromProto(source, prop);
    return desc ? `value` in desc ? desc.value : (
      // This is a very special case, if the prop is a getter defined by the
      // prototype, we should invoke it with the draft as context!
      desc.get?.call(state.draft_)
    ) : void 0;
  }
  function getDescriptorFromProto(source, prop) {
    if (!(prop in source))
      return void 0;
    let proto = getPrototypeOf(source);
    while (proto) {
      const desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (desc)
        return desc;
      proto = getPrototypeOf(proto);
    }
    return void 0;
  }
  function markChanged(state) {
    if (!state.modified_) {
      state.modified_ = true;
      if (state.parent_) {
        markChanged(state.parent_);
      }
    }
  }
  function prepareCopy(state) {
    if (!state.copy_) {
      state.copy_ = shallowCopy(
        state.base_,
        state.scope_.immer_.useStrictShallowCopy_
      );
    }
  }
  var Immer2 = class {
    constructor(config) {
      this.autoFreeze_ = true;
      this.useStrictShallowCopy_ = false;
      this.useStrictIteration_ = true;
      this.produce = (base, recipe, patchListener) => {
        if (typeof base === "function" && typeof recipe !== "function") {
          const defaultBase = recipe;
          recipe = base;
          const self = this;
          return function curriedProduce(base2 = defaultBase, ...args) {
            return self.produce(base2, (draft) => recipe.call(this, draft, ...args));
          };
        }
        if (typeof recipe !== "function")
          die(6);
        if (patchListener !== void 0 && typeof patchListener !== "function")
          die(7);
        let result;
        if (isDraftable(base)) {
          const scope = enterScope(this);
          const proxy = createProxy(base, void 0);
          let hasError = true;
          try {
            result = recipe(proxy);
            hasError = false;
          } finally {
            if (hasError)
              revokeScope(scope);
            else
              leaveScope(scope);
          }
          usePatchesInScope(scope, patchListener);
          return processResult(result, scope);
        } else if (!base || typeof base !== "object") {
          result = recipe(base);
          if (result === void 0)
            result = base;
          if (result === NOTHING)
            result = void 0;
          if (this.autoFreeze_)
            freeze(result, true);
          if (patchListener) {
            const p = [];
            const ip = [];
            getPlugin("Patches").generateReplacementPatches_(base, result, p, ip);
            patchListener(p, ip);
          }
          return result;
        } else
          die(1, base);
      };
      this.produceWithPatches = (base, recipe) => {
        if (typeof base === "function") {
          return (state, ...args) => this.produceWithPatches(state, (draft) => base(draft, ...args));
        }
        let patches, inversePatches;
        const result = this.produce(base, recipe, (p, ip) => {
          patches = p;
          inversePatches = ip;
        });
        return [result, patches, inversePatches];
      };
      if (typeof config?.autoFreeze === "boolean")
        this.setAutoFreeze(config.autoFreeze);
      if (typeof config?.useStrictShallowCopy === "boolean")
        this.setUseStrictShallowCopy(config.useStrictShallowCopy);
      if (typeof config?.useStrictIteration === "boolean")
        this.setUseStrictIteration(config.useStrictIteration);
    }
    createDraft(base) {
      if (!isDraftable(base))
        die(8);
      if (isDraft(base))
        base = current(base);
      const scope = enterScope(this);
      const proxy = createProxy(base, void 0);
      proxy[DRAFT_STATE].isManual_ = true;
      leaveScope(scope);
      return proxy;
    }
    finishDraft(draft, patchListener) {
      const state = draft && draft[DRAFT_STATE];
      if (!state || !state.isManual_)
        die(9);
      const { scope_: scope } = state;
      usePatchesInScope(scope, patchListener);
      return processResult(void 0, scope);
    }
    /**
     * Pass true to automatically freeze all copies created by Immer.
     *
     * By default, auto-freezing is enabled.
     */
    setAutoFreeze(value) {
      this.autoFreeze_ = value;
    }
    /**
     * Pass true to enable strict shallow copy.
     *
     * By default, immer does not copy the object descriptors such as getter, setter and non-enumrable properties.
     */
    setUseStrictShallowCopy(value) {
      this.useStrictShallowCopy_ = value;
    }
    /**
     * Pass false to use faster iteration that skips non-enumerable properties
     * but still handles symbols for compatibility.
     *
     * By default, strict iteration is enabled (includes all own properties).
     */
    setUseStrictIteration(value) {
      this.useStrictIteration_ = value;
    }
    shouldUseStrictIteration() {
      return this.useStrictIteration_;
    }
    applyPatches(base, patches) {
      let i;
      for (i = patches.length - 1; i >= 0; i--) {
        const patch = patches[i];
        if (patch.path.length === 0 && patch.op === "replace") {
          base = patch.value;
          break;
        }
      }
      if (i > -1) {
        patches = patches.slice(i + 1);
      }
      const applyPatchesImpl = getPlugin("Patches").applyPatches_;
      if (isDraft(base)) {
        return applyPatchesImpl(base, patches);
      }
      return this.produce(
        base,
        (draft) => applyPatchesImpl(draft, patches)
      );
    }
  };
  function createProxy(value, parent) {
    const draft = isMap(value) ? getPlugin("MapSet").proxyMap_(value, parent) : isSet(value) ? getPlugin("MapSet").proxySet_(value, parent) : createProxyProxy(value, parent);
    const scope = parent ? parent.scope_ : getCurrentScope();
    scope.drafts_.push(draft);
    return draft;
  }
  function current(value) {
    if (!isDraft(value))
      die(10, value);
    return currentImpl(value);
  }
  function currentImpl(value) {
    if (!isDraftable(value) || isFrozen(value))
      return value;
    const state = value[DRAFT_STATE];
    let copy;
    let strict = true;
    if (state) {
      if (!state.modified_)
        return state.base_;
      state.finalized_ = true;
      copy = shallowCopy(value, state.scope_.immer_.useStrictShallowCopy_);
      strict = state.scope_.immer_.shouldUseStrictIteration();
    } else {
      copy = shallowCopy(value, true);
    }
    each(
      copy,
      (key, childValue) => {
        set(copy, key, currentImpl(childValue));
      },
      strict
    );
    if (state) {
      state.finalized_ = false;
    }
    return copy;
  }
  function enablePatches() {
    const errorOffset = 16;
    if (true) {
      errors.push(
        'Sets cannot have "replace" patches.',
        function(op) {
          return "Unsupported patch operation: " + op;
        },
        function(path) {
          return "Cannot apply patch, path doesn't resolve: " + path;
        },
        "Patching reserved attributes like __proto__, prototype and constructor is not allowed"
      );
    }
    const REPLACE = "replace";
    const ADD = "add";
    const REMOVE = "remove";
    function generatePatches_(state, basePath, patches, inversePatches) {
      switch (state.type_) {
        case 0:
        case 2:
          return generatePatchesFromAssigned(
            state,
            basePath,
            patches,
            inversePatches
          );
        case 1:
          return generateArrayPatches(state, basePath, patches, inversePatches);
        case 3:
          return generateSetPatches(
            state,
            basePath,
            patches,
            inversePatches
          );
      }
    }
    function generateArrayPatches(state, basePath, patches, inversePatches) {
      let { base_, assigned_ } = state;
      let copy_ = state.copy_;
      if (copy_.length < base_.length) {
        ;
        [base_, copy_] = [copy_, base_];
        [patches, inversePatches] = [inversePatches, patches];
      }
      for (let i = 0; i < base_.length; i++) {
        if (assigned_[i] && copy_[i] !== base_[i]) {
          const path = basePath.concat([i]);
          patches.push({
            op: REPLACE,
            path,
            // Need to maybe clone it, as it can in fact be the original value
            // due to the base/copy inversion at the start of this function
            value: clonePatchValueIfNeeded(copy_[i])
          });
          inversePatches.push({
            op: REPLACE,
            path,
            value: clonePatchValueIfNeeded(base_[i])
          });
        }
      }
      for (let i = base_.length; i < copy_.length; i++) {
        const path = basePath.concat([i]);
        patches.push({
          op: ADD,
          path,
          // Need to maybe clone it, as it can in fact be the original value
          // due to the base/copy inversion at the start of this function
          value: clonePatchValueIfNeeded(copy_[i])
        });
      }
      for (let i = copy_.length - 1; base_.length <= i; --i) {
        const path = basePath.concat([i]);
        inversePatches.push({
          op: REMOVE,
          path
        });
      }
    }
    function generatePatchesFromAssigned(state, basePath, patches, inversePatches) {
      const { base_, copy_ } = state;
      each(state.assigned_, (key, assignedValue) => {
        const origValue = get(base_, key);
        const value = get(copy_, key);
        const op = !assignedValue ? REMOVE : has(base_, key) ? REPLACE : ADD;
        if (origValue === value && op === REPLACE)
          return;
        const path = basePath.concat(key);
        patches.push(op === REMOVE ? { op, path } : { op, path, value });
        inversePatches.push(
          op === ADD ? { op: REMOVE, path } : op === REMOVE ? { op: ADD, path, value: clonePatchValueIfNeeded(origValue) } : { op: REPLACE, path, value: clonePatchValueIfNeeded(origValue) }
        );
      });
    }
    function generateSetPatches(state, basePath, patches, inversePatches) {
      let { base_, copy_ } = state;
      let i = 0;
      base_.forEach((value) => {
        if (!copy_.has(value)) {
          const path = basePath.concat([i]);
          patches.push({
            op: REMOVE,
            path,
            value
          });
          inversePatches.unshift({
            op: ADD,
            path,
            value
          });
        }
        i++;
      });
      i = 0;
      copy_.forEach((value) => {
        if (!base_.has(value)) {
          const path = basePath.concat([i]);
          patches.push({
            op: ADD,
            path,
            value
          });
          inversePatches.unshift({
            op: REMOVE,
            path,
            value
          });
        }
        i++;
      });
    }
    function generateReplacementPatches_(baseValue, replacement, patches, inversePatches) {
      patches.push({
        op: REPLACE,
        path: [],
        value: replacement === NOTHING ? void 0 : replacement
      });
      inversePatches.push({
        op: REPLACE,
        path: [],
        value: baseValue
      });
    }
    function applyPatches_(draft, patches) {
      patches.forEach((patch) => {
        const { path, op } = patch;
        let base = draft;
        for (let i = 0; i < path.length - 1; i++) {
          const parentType = getArchtype(base);
          let p = path[i];
          if (typeof p !== "string" && typeof p !== "number") {
            p = "" + p;
          }
          if ((parentType === 0 || parentType === 1) && (p === "__proto__" || p === "constructor"))
            die(errorOffset + 3);
          if (typeof base === "function" && p === "prototype")
            die(errorOffset + 3);
          base = get(base, p);
          if (typeof base !== "object")
            die(errorOffset + 2, path.join("/"));
        }
        const type = getArchtype(base);
        const value = deepClonePatchValue(patch.value);
        const key = path[path.length - 1];
        switch (op) {
          case REPLACE:
            switch (type) {
              case 2:
                return base.set(key, value);
              case 3:
                die(errorOffset);
              default:
                return base[key] = value;
            }
          case ADD:
            switch (type) {
              case 1:
                return key === "-" ? base.push(value) : base.splice(key, 0, value);
              case 2:
                return base.set(key, value);
              case 3:
                return base.add(value);
              default:
                return base[key] = value;
            }
          case REMOVE:
            switch (type) {
              case 1:
                return base.splice(key, 1);
              case 2:
                return base.delete(key);
              case 3:
                return base.delete(patch.value);
              default:
                return delete base[key];
            }
          default:
            die(errorOffset + 1, op);
        }
      });
      return draft;
    }
    function deepClonePatchValue(obj) {
      if (!isDraftable(obj))
        return obj;
      if (Array.isArray(obj))
        return obj.map(deepClonePatchValue);
      if (isMap(obj))
        return new Map(
          Array.from(obj.entries()).map(([k, v]) => [k, deepClonePatchValue(v)])
        );
      if (isSet(obj))
        return new Set(Array.from(obj).map(deepClonePatchValue));
      const cloned = Object.create(getPrototypeOf(obj));
      for (const key in obj)
        cloned[key] = deepClonePatchValue(obj[key]);
      if (has(obj, DRAFTABLE))
        cloned[DRAFTABLE] = obj[DRAFTABLE];
      return cloned;
    }
    function clonePatchValueIfNeeded(obj) {
      if (isDraft(obj)) {
        return deepClonePatchValue(obj);
      } else
        return obj;
    }
    loadPlugin("Patches", {
      applyPatches_,
      generatePatches_,
      generateReplacementPatches_
    });
  }
  var immer = new Immer2();
  var produce = immer.produce;
  var produceWithPatches = /* @__PURE__ */ immer.produceWithPatches.bind(
    immer
  );

  // node_modules/@owlbear-rodeo/sdk/lib/api/scene/SceneItemsApi.js
  var __awaiter7 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  enablePatches();
  var SceneItemsApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    getItems(filter) {
      return __awaiter7(this, void 0, void 0, function* () {
        if (Array.isArray(filter)) {
          const { items } = yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_GET_ITEMS", { ids: filter });
          return items;
        } else if (filter) {
          const { items } = yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_GET_ALL_ITEMS", {});
          return items.filter(filter);
        } else {
          const { items } = yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_GET_ALL_ITEMS", {});
          return items;
        }
      });
    }
    isItemArray(value) {
      return Array.isArray(value) && value.every((item) => typeof item !== "string");
    }
    updateItems(filterOrItems, update) {
      return __awaiter7(this, void 0, void 0, function* () {
        let items;
        if (this.isItemArray(filterOrItems)) {
          items = filterOrItems;
        } else {
          items = yield this.getItems(filterOrItems);
        }
        const [nextState, patches] = produceWithPatches(items, update);
        const nextUpdates = nextState.map((item) => ({
          id: item.id,
          type: item.type
        }));
        for (const patch of patches) {
          const [index, key] = patch.path;
          if (typeof index === "number" && typeof key === "string") {
            nextUpdates[index][key] = nextState[index][key];
          }
        }
        const updates = nextUpdates.filter(
          // Ensure that there are updates besides the default ID and type
          (update2) => Object.keys(update2).length > 2
        );
        if (updates.length === 0) {
          return;
        }
        yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_UPDATE_ITEMS", {
          updates
        });
      });
    }
    addItems(items) {
      return __awaiter7(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_ADD_ITEMS", {
          items
        });
      });
    }
    deleteItems(ids) {
      return __awaiter7(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_DELETE_ITEMS", {
          ids
        });
      });
    }
    getItemAttachments(ids) {
      return __awaiter7(this, void 0, void 0, function* () {
        const { items } = yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_GET_ITEM_ATTACHMENTS", { ids });
        return items;
      });
    }
    getItemBounds(ids) {
      return __awaiter7(this, void 0, void 0, function* () {
        const { bounds } = yield this.messageBus.sendAsync("OBR_SCENE_ITEMS_GET_ITEM_BOUNDS", { ids });
        return bounds;
      });
    }
    onChange(callback) {
      const handleChange = (data) => {
        callback(data.items);
      };
      this.messageBus.send("OBR_SCENE_ITEMS_SUBSCRIBE", {});
      this.messageBus.on("OBR_SCENE_ITEMS_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_SCENE_ITEMS_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_SCENE_ITEMS_EVENT_CHANGE", handleChange);
      };
    }
  };
  var SceneItemsApi_default = SceneItemsApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/scene/SceneLocalApi.js
  var __awaiter8 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  enablePatches();
  var SceneLocalApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    getItems(filter) {
      return __awaiter8(this, void 0, void 0, function* () {
        if (Array.isArray(filter)) {
          const { items } = yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_GET_ITEMS", { ids: filter });
          return items;
        } else if (filter) {
          const { items } = yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_GET_ALL_ITEMS", {});
          return items.filter(filter);
        } else {
          const { items } = yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_GET_ALL_ITEMS", {});
          return items;
        }
      });
    }
    isItemArray(value) {
      return Array.isArray(value) && value.every((item) => typeof item !== "string");
    }
    updateItems(filterOrItems, update, fastUpdate) {
      return __awaiter8(this, void 0, void 0, function* () {
        let items;
        if (this.isItemArray(filterOrItems)) {
          items = filterOrItems;
        } else {
          items = yield this.getItems(filterOrItems);
        }
        const [nextState, patches] = produceWithPatches(items, update);
        const nextUpdates = nextState.map((item) => ({
          id: item.id,
          type: item.type
        }));
        for (const patch of patches) {
          const [index, key] = patch.path;
          if (typeof index === "number" && typeof key === "string") {
            nextUpdates[index][key] = nextState[index][key];
          }
        }
        const updates = nextUpdates.filter(
          // Ensure that there are updates besides the default ID and type
          (update2) => Object.keys(update2).length > 2
        );
        if (updates.length === 0) {
          return;
        }
        yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_UPDATE_ITEMS", {
          updates,
          fastUpdate
        });
      });
    }
    addItems(items) {
      return __awaiter8(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_ADD_ITEMS", {
          items
        });
      });
    }
    deleteItems(ids) {
      return __awaiter8(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_DELETE_ITEMS", {
          ids
        });
      });
    }
    getItemAttachments(ids) {
      return __awaiter8(this, void 0, void 0, function* () {
        const { items } = yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_GET_ITEM_ATTACHMENTS", { ids });
        return items;
      });
    }
    getItemBounds(ids) {
      return __awaiter8(this, void 0, void 0, function* () {
        const { bounds } = yield this.messageBus.sendAsync("OBR_SCENE_LOCAL_GET_ITEM_BOUNDS", { ids });
        return bounds;
      });
    }
    onChange(callback) {
      const handleChange = (data) => {
        callback(data.items);
      };
      this.messageBus.send("OBR_SCENE_LOCAL_SUBSCRIBE", {});
      this.messageBus.on("OBR_SCENE_LOCAL_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_SCENE_LOCAL_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_SCENE_LOCAL_EVENT_CHANGE", handleChange);
      };
    }
  };
  var SceneLocalApi_default = SceneLocalApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/scene/SceneApi.js
  var __awaiter9 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var SceneApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
      this.grid = new SceneGridApi_default(messageBus2);
      this.fog = new SceneFogApi_default(messageBus2);
      this.history = new SceneHistoryApi_default(messageBus2);
      this.items = new SceneItemsApi_default(messageBus2);
      this.local = new SceneLocalApi_default(messageBus2);
    }
    isReady() {
      return __awaiter9(this, void 0, void 0, function* () {
        const { ready } = yield this.messageBus.sendAsync("OBR_SCENE_IS_READY", {});
        return ready;
      });
    }
    onReadyChange(callback) {
      const handleChange = (data) => {
        callback(data.ready);
      };
      this.messageBus.send("OBR_SCENE_READY_SUBSCRIBE", {});
      this.messageBus.on("OBR_SCENE_EVENT_READY_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_SCENE_READY_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_SCENE_EVENT_READY_CHANGE", handleChange);
      };
    }
    getMetadata() {
      return __awaiter9(this, void 0, void 0, function* () {
        const { metadata } = yield this.messageBus.sendAsync("OBR_SCENE_GET_METADATA", {});
        return metadata;
      });
    }
    setMetadata(update) {
      return __awaiter9(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_SCENE_SET_METADATA", { update });
      });
    }
    onMetadataChange(callback) {
      const handleChange = (data) => {
        callback(data.metadata);
      };
      this.messageBus.send("OBR_SCENE_METADATA_SUBSCRIBE", {});
      this.messageBus.on("OBR_SCENE_METADATA_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_SCENE_METADATA_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_SCENE_METADATA_EVENT_CHANGE", handleChange);
      };
    }
  };
  var SceneApi_default = SceneApi;

  // node_modules/@owlbear-rodeo/sdk/lib/common/normalize.js
  function normalizeUrl(url) {
    return url.startsWith("http") ? url : `${window.location.origin}${url}`;
  }
  function normalizeIconPaths(icons) {
    return icons.map((base) => Object.assign(Object.assign({}, base), { icon: normalizeUrl(base.icon) }));
  }
  function normalizeUrlObject(urlObject) {
    return Object.assign(Object.assign({}, urlObject), { url: normalizeUrl(urlObject.url) });
  }

  // node_modules/@owlbear-rodeo/sdk/lib/api/ContextMenuApi.js
  var __awaiter10 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var ContextMenuApi = class {
    constructor(messageBus2) {
      this.contextMenus = {};
      this.handleClick = (event) => {
        var _a;
        const menu = this.contextMenus[event.id];
        if (menu) {
          (_a = menu.onClick) === null || _a === void 0 ? void 0 : _a.call(menu, event.context, event.elementId);
        }
      };
      this.messageBus = messageBus2;
      messageBus2.on("OBR_CONTEXT_MENU_EVENT_CLICK", this.handleClick);
    }
    create(contextMenu) {
      return __awaiter10(this, void 0, void 0, function* () {
        this.messageBus.sendAsync("OBR_CONTEXT_MENU_CREATE", {
          id: contextMenu.id,
          shortcut: contextMenu.shortcut,
          icons: normalizeIconPaths(contextMenu.icons),
          embed: contextMenu.embed && normalizeUrlObject(contextMenu.embed)
        });
        this.contextMenus[contextMenu.id] = contextMenu;
      });
    }
    remove(id) {
      return __awaiter10(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_CONTEXT_MENU_REMOVE", { id });
        delete this.contextMenus[id];
      });
    }
  };
  var ContextMenuApi_default = ContextMenuApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/ToolApi.js
  var __awaiter11 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var ToolApi = class {
    constructor(messageBus2) {
      this.tools = {};
      this.toolActions = {};
      this.toolModes = {};
      this.handleToolClick = (event) => {
        const tool = this.tools[event.id];
        if (tool) {
          if (tool.onClick) {
            const result = tool.onClick(event.context, event.elementId);
            Promise.resolve(result).then((activate) => {
              if (activate) {
                this.messageBus.send("OBR_TOOL_ACTIVATE", {
                  id: event.id
                });
              }
            });
          } else {
            this.messageBus.send("OBR_TOOL_ACTIVATE", {
              id: event.id
            });
          }
        }
      };
      this.handleToolActionClick = (event) => {
        var _a;
        const action = this.toolActions[event.id];
        if (action) {
          (_a = action.onClick) === null || _a === void 0 ? void 0 : _a.call(action, event.context, event.elementId);
        }
      };
      this.handleToolModeClick = (event) => {
        const mode = this.toolModes[event.id];
        if (mode) {
          if (mode.onClick) {
            const result = mode.onClick(event.context, event.elementId);
            Promise.resolve(result).then((activate) => {
              if (activate) {
                this.messageBus.send("OBR_TOOL_MODE_ACTIVATE", {
                  toolId: event.context.activeTool,
                  modeId: event.id
                });
              }
            });
          } else {
            this.messageBus.send("OBR_TOOL_MODE_ACTIVATE", {
              toolId: event.context.activeTool,
              modeId: event.id
            });
          }
        }
      };
      this.handleToolModeToolClick = (event) => {
        const mode = this.toolModes[event.id];
        if (mode) {
          if (mode.onToolClick) {
            const result = mode.onToolClick(event.context, event.event);
            Promise.resolve(result).then((select) => {
              if (select && event.event.target && !event.event.target.locked) {
                this.messageBus.sendAsync("OBR_PLAYER_SELECT", {
                  items: [event.event.target.id]
                });
              }
            });
          } else {
            if (event.event.target && !event.event.target.locked) {
              this.messageBus.sendAsync("OBR_PLAYER_SELECT", {
                items: [event.event.target.id]
              });
            }
          }
        }
      };
      this.handleToolModeToolDoubleClick = (event) => {
        const mode = this.toolModes[event.id];
        if (mode) {
          if (mode.onToolDoubleClick) {
            const result = mode.onToolDoubleClick(event.context, event.event);
            Promise.resolve(result).then((select) => {
              if (select && event.event.target) {
                this.messageBus.sendAsync("OBR_PLAYER_SELECT", {
                  items: [event.event.target.id]
                });
              }
            });
          } else {
            if (event.event.target) {
              this.messageBus.sendAsync("OBR_PLAYER_SELECT", {
                items: [event.event.target.id]
              });
            }
          }
        }
      };
      this.handleToolModeToolDown = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onToolDown) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeToolMove = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onToolMove) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeToolUp = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onToolUp) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeToolDragStart = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onToolDragStart) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeToolDragMove = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onToolDragMove) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeToolDragEnd = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onToolDragEnd) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeToolDragCancel = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onToolDragCancel) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeKeyDown = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onKeyDown) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeKeyUp = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onKeyUp) === null || _a === void 0 ? void 0 : _a.call(mode, event.context, event.event);
        }
      };
      this.handleToolModeActivate = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onActivate) === null || _a === void 0 ? void 0 : _a.call(mode, event.context);
        }
      };
      this.handleToolModeDeactivate = (event) => {
        var _a;
        const mode = this.toolModes[event.id];
        if (mode) {
          (_a = mode.onDeactivate) === null || _a === void 0 ? void 0 : _a.call(mode, event.context);
        }
      };
      this.messageBus = messageBus2;
      messageBus2.on("OBR_TOOL_EVENT_CLICK", this.handleToolClick);
      messageBus2.on("OBR_TOOL_ACTION_EVENT_CLICK", this.handleToolActionClick);
      messageBus2.on("OBR_TOOL_MODE_EVENT_CLICK", this.handleToolModeClick);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_CLICK", this.handleToolModeToolClick);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_DOUBLE_CLICK", this.handleToolModeToolDoubleClick);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_DOWN", this.handleToolModeToolDown);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_MOVE", this.handleToolModeToolMove);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_UP", this.handleToolModeToolUp);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_DRAG_START", this.handleToolModeToolDragStart);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_DRAG_MOVE", this.handleToolModeToolDragMove);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_DRAG_END", this.handleToolModeToolDragEnd);
      messageBus2.on("OBR_TOOL_MODE_EVENT_TOOL_DRAG_CANCEL", this.handleToolModeToolDragCancel);
      messageBus2.on("OBR_TOOL_MODE_EVENT_KEY_DOWN", this.handleToolModeKeyDown);
      messageBus2.on("OBR_TOOL_MODE_EVENT_KEY_UP", this.handleToolModeKeyUp);
      messageBus2.on("OBR_TOOL_MODE_EVENT_ACTIVATE", this.handleToolModeActivate);
      messageBus2.on("OBR_TOOL_MODE_EVENT_DEACTIVATE", this.handleToolModeDeactivate);
    }
    create(tool) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_CREATE", {
          id: tool.id,
          shortcut: tool.shortcut,
          defaultMode: tool.defaultMode,
          defaultMetadata: tool.defaultMetadata,
          icons: normalizeIconPaths(tool.icons),
          disabled: tool.disabled
        });
        this.tools[tool.id] = tool;
      });
    }
    remove(id) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_REMOVE", { id });
        delete this.tools[id];
      });
    }
    activateTool(id) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_ACTIVATE", { id });
      });
    }
    getActiveTool() {
      return __awaiter11(this, void 0, void 0, function* () {
        const { id } = yield this.messageBus.sendAsync("OBR_TOOL_GET_ACTIVE", {});
        return id;
      });
    }
    onToolChange(callback) {
      const handleChange = (data) => {
        callback(data.id);
      };
      this.messageBus.send("OBR_TOOL_ACTIVE_SUBSCRIBE", {});
      this.messageBus.on("OBR_TOOL_ACTIVE_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_TOOL_ACTIVE_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_TOOL_ACTIVE_EVENT_CHANGE", handleChange);
      };
    }
    getMetadata(id) {
      return __awaiter11(this, void 0, void 0, function* () {
        const { metadata } = yield this.messageBus.sendAsync("OBR_TOOL_GET_METADATA", { id });
        return metadata;
      });
    }
    setMetadata(toolId, update) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_SET_METADATA", {
          toolId,
          update
        });
      });
    }
    createAction(action) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_ACTION_CREATE", {
          id: action.id,
          shortcut: action.shortcut,
          icons: normalizeIconPaths(action.icons),
          disabled: action.disabled
        });
        this.toolActions[action.id] = action;
      });
    }
    removeAction(id) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_ACTION_REMOVE", { id });
        delete this.tools[id];
      });
    }
    createMode(mode) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_MODE_CREATE", {
          id: mode.id,
          shortcut: mode.shortcut,
          icons: normalizeIconPaths(mode.icons),
          preventDrag: mode.preventDrag,
          disabled: mode.disabled,
          cursors: mode.cursors
        });
        this.toolModes[mode.id] = mode;
      });
    }
    removeMode(id) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_MODE_REMOVE", { id });
        delete this.tools[id];
      });
    }
    activateMode(toolId, modeId) {
      return __awaiter11(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_TOOL_MODE_ACTIVATE", {
          toolId,
          modeId
        });
      });
    }
    getActiveToolMode() {
      return __awaiter11(this, void 0, void 0, function* () {
        const { id } = yield this.messageBus.sendAsync("OBR_TOOL_MODE_GET_ACTIVE", {});
        return id;
      });
    }
    onToolModeChange(callback) {
      const handleChange = (data) => {
        callback(data.id);
      };
      this.messageBus.send("OBR_TOOL_MODE_ACTIVE_SUBSCRIBE", {});
      this.messageBus.on("OBR_TOOL_MODE_ACTIVE_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_TOOL_MODE_ACTIVE_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_TOOL_MODE_ACTIVE_EVENT_CHANGE", handleChange);
      };
    }
  };
  var ToolApi_default = ToolApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/PopoverApi.js
  var __awaiter12 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var PopoverApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    open(popover) {
      return __awaiter12(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_POPOVER_OPEN", Object.assign({}, normalizeUrlObject(popover)));
      });
    }
    close(id) {
      return __awaiter12(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_POPOVER_CLOSE", { id });
      });
    }
    getWidth(id) {
      return __awaiter12(this, void 0, void 0, function* () {
        const { width } = yield this.messageBus.sendAsync("OBR_POPOVER_GET_WIDTH", { id });
        return width;
      });
    }
    setWidth(id, width) {
      return __awaiter12(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_POPOVER_SET_WIDTH", { id, width });
      });
    }
    getHeight(id) {
      return __awaiter12(this, void 0, void 0, function* () {
        const { height } = yield this.messageBus.sendAsync("OBR_POPOVER_GET_HEIGHT", { id });
        return height;
      });
    }
    setHeight(id, height) {
      return __awaiter12(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_POPOVER_SET_HEIGHT", { id, height });
      });
    }
  };
  var PopoverApi_default = PopoverApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/ModalApi.js
  var __awaiter13 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var ModalApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    open(modal) {
      return __awaiter13(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_MODAL_OPEN", Object.assign({}, normalizeUrlObject(modal)));
      });
    }
    close(id) {
      return __awaiter13(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_MODAL_CLOSE", { id });
      });
    }
  };
  var ModalApi_default = ModalApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/ActionApi.js
  var __awaiter14 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var ActionApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    getWidth() {
      return __awaiter14(this, void 0, void 0, function* () {
        const { width } = yield this.messageBus.sendAsync("OBR_ACTION_GET_WIDTH", {});
        return width;
      });
    }
    setWidth(width) {
      return __awaiter14(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ACTION_SET_WIDTH", { width });
      });
    }
    getHeight() {
      return __awaiter14(this, void 0, void 0, function* () {
        const { height } = yield this.messageBus.sendAsync("OBR_ACTION_GET_HEIGHT", {});
        return height;
      });
    }
    setHeight(height) {
      return __awaiter14(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ACTION_SET_HEIGHT", { height });
      });
    }
    getBadgeText() {
      return __awaiter14(this, void 0, void 0, function* () {
        const { badgeText } = yield this.messageBus.sendAsync("OBR_ACTION_GET_BADGE_TEXT", {});
        return badgeText;
      });
    }
    setBadgeText(badgeText) {
      return __awaiter14(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ACTION_SET_BADGE_TEXT", { badgeText });
      });
    }
    getBadgeBackgroundColor() {
      return __awaiter14(this, void 0, void 0, function* () {
        const { badgeBackgroundColor } = yield this.messageBus.sendAsync("OBR_ACTION_GET_BADGE_BACKGROUND_COLOR", {});
        return badgeBackgroundColor;
      });
    }
    setBadgeBackgroundColor(badgeBackgroundColor) {
      return __awaiter14(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ACTION_SET_BADGE_BACKGROUND_COLOR", {
          badgeBackgroundColor
        });
      });
    }
    getIcon() {
      return __awaiter14(this, void 0, void 0, function* () {
        const { icon } = yield this.messageBus.sendAsync("OBR_ACTION_GET_ICON", {});
        return icon;
      });
    }
    setIcon(icon) {
      return __awaiter14(this, void 0, void 0, function* () {
        const data = normalizeIconPaths([{ icon }]);
        yield this.messageBus.sendAsync("OBR_ACTION_SET_ICON", {
          icon: data[0].icon
        });
      });
    }
    getTitle() {
      return __awaiter14(this, void 0, void 0, function* () {
        const { title } = yield this.messageBus.sendAsync("OBR_ACTION_GET_TITLE", {});
        return title;
      });
    }
    setTitle(title) {
      return __awaiter14(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ACTION_SET_TITLE", { title });
      });
    }
    isOpen() {
      return __awaiter14(this, void 0, void 0, function* () {
        const { isOpen } = yield this.messageBus.sendAsync("OBR_ACTION_GET_IS_OPEN", {});
        return isOpen;
      });
    }
    open() {
      return __awaiter14(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ACTION_OPEN", {});
      });
    }
    close() {
      return __awaiter14(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ACTION_CLOSE", {});
      });
    }
    onOpenChange(callback) {
      const handleChange = (data) => {
        callback(data.isOpen);
      };
      this.messageBus.send("OBR_ACTION_IS_OPEN_SUBSCRIBE", {});
      this.messageBus.on("OBR_ACTION_IS_OPEN_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_IS_OPEN_ACTION_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_ACTION_IS_OPEN_EVENT_CHANGE", handleChange);
      };
    }
  };
  var ActionApi_default = ActionApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/InteractionApi.js
  var __awaiter15 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  enablePatches();
  var InteractionApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    startItemInteraction(baseState) {
      return __awaiter15(this, void 0, void 0, function* () {
        const { id } = yield this.messageBus.sendAsync("OBR_INTERACTION_START_ITEM_INTERACTION", { baseState });
        let prev = baseState;
        const dispatcher = (update) => {
          const [next, patches] = produceWithPatches(prev, update);
          prev = next;
          this.messageBus.send("OBR_INTERACTION_UPDATE_ITEM_INTERACTION", {
            id,
            patches
          });
          return next;
        };
        const stop = () => {
          this.messageBus.send("OBR_INTERACTION_STOP_ITEM_INTERACTION", { id });
        };
        return [dispatcher, stop];
      });
    }
  };
  var InteractionApi_default = InteractionApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/PartyApi.js
  var __awaiter16 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var PartyApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    getPlayers() {
      return __awaiter16(this, void 0, void 0, function* () {
        const { players } = yield this.messageBus.sendAsync("OBR_PARTY_GET_PLAYERS", {});
        return players;
      });
    }
    onChange(callback) {
      const handleChange = (data) => {
        callback(data.players);
      };
      this.messageBus.send("OBR_PARTY_SUBSCRIBE", {});
      this.messageBus.on("OBR_PARTY_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_PARTY_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_PARTY_EVENT_CHANGE", handleChange);
      };
    }
  };
  var PartyApi_default = PartyApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/RoomApi.js
  var __awaiter17 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var RoomApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    get id() {
      return this.messageBus.roomId;
    }
    getPermissions() {
      return __awaiter17(this, void 0, void 0, function* () {
        const { permissions } = yield this.messageBus.sendAsync("OBR_ROOM_GET_PERMISSIONS", {});
        return permissions;
      });
    }
    getMetadata() {
      return __awaiter17(this, void 0, void 0, function* () {
        const { metadata } = yield this.messageBus.sendAsync("OBR_ROOM_GET_METADATA", {});
        return metadata;
      });
    }
    setMetadata(update) {
      return __awaiter17(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ROOM_SET_METADATA", { update });
      });
    }
    onMetadataChange(callback) {
      const handleChange = (data) => {
        callback(data.metadata);
      };
      this.messageBus.send("OBR_ROOM_METADATA_SUBSCRIBE", {});
      this.messageBus.on("OBR_ROOM_METADATA_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_METADATA_ROOM_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_ROOM_METADATA_EVENT_CHANGE", handleChange);
      };
    }
    onPermissionsChange(callback) {
      const handleChange = (data) => {
        callback(data.permissions);
      };
      this.messageBus.send("OBR_ROOM_PERMISSIONS_SUBSCRIBE", {});
      this.messageBus.on("OBR_ROOM_PERMISSIONS_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_PERMISSIONS_ROOM_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_ROOM_PERMISSIONS_EVENT_CHANGE", handleChange);
      };
    }
  };
  var RoomApi_default = RoomApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/ThemeApi.js
  var __awaiter18 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var ThemeApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    getTheme() {
      return __awaiter18(this, void 0, void 0, function* () {
        const { theme } = yield this.messageBus.sendAsync("OBR_THEME_GET_THEME", {});
        return theme;
      });
    }
    onChange(callback) {
      const handleChange = (data) => {
        callback(data.theme);
      };
      this.messageBus.send("OBR_THEME_SUBSCRIBE", {});
      this.messageBus.on("OBR_THEME_EVENT_CHANGE", handleChange);
      return () => {
        this.messageBus.send("OBR_THEME_UNSUBSCRIBE", {});
        this.messageBus.off("OBR_THEME_EVENT_CHANGE", handleChange);
      };
    }
  };
  var ThemeApi_default = ThemeApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/AssetsApi.js
  var __awaiter19 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var AssetsApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    uploadImages(images, typeHint) {
      return __awaiter19(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ASSETS_UPLOAD_IMAGES", {
          images,
          typeHint
        });
      });
    }
    uploadScenes(scenes, disableShowScenes) {
      return __awaiter19(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_ASSETS_UPLOAD_SCENES", {
          scenes,
          disableShowScenes
        });
      });
    }
    downloadImages(multiple, defaultSearch, typeHint) {
      return __awaiter19(this, void 0, void 0, function* () {
        const { images } = yield this.messageBus.sendAsync("OBR_ASSETS_DOWNLOAD_IMAGES", { multiple, defaultSearch, typeHint }, -1);
        return images;
      });
    }
    downloadScenes(multiple, defaultSearch) {
      return __awaiter19(this, void 0, void 0, function* () {
        const { scenes } = yield this.messageBus.sendAsync("OBR_ASSETS_DOWNLOAD_SCENES", { multiple, defaultSearch }, -1);
        return scenes;
      });
    }
  };
  var AssetsApi_default = AssetsApi;

  // node_modules/@owlbear-rodeo/sdk/lib/api/BroadcastApi.js
  var __awaiter20 = function(thisArg, _arguments, P, generator) {
    function adopt(value) {
      return value instanceof P ? value : new P(function(resolve) {
        resolve(value);
      });
    }
    return new (P || (P = Promise))(function(resolve, reject) {
      function fulfilled(value) {
        try {
          step2(generator.next(value));
        } catch (e) {
          reject(e);
        }
      }
      function rejected(value) {
        try {
          step2(generator["throw"](value));
        } catch (e) {
          reject(e);
        }
      }
      function step2(result) {
        result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
      }
      step2((generator = generator.apply(thisArg, _arguments || [])).next());
    });
  };
  var BroadcastApi = class {
    constructor(messageBus2) {
      this.messageBus = messageBus2;
    }
    sendMessage(channel2, data, options) {
      return __awaiter20(this, void 0, void 0, function* () {
        yield this.messageBus.sendAsync("OBR_BROADCAST_SEND_MESSAGE", {
          channel: channel2,
          data,
          options
        });
      });
    }
    onMessage(channel2, callback) {
      this.messageBus.send("OBR_BROADCAST_SUBSCRIBE", { channel: channel2 });
      this.messageBus.on(`OBR_BROADCAST_MESSAGE_${channel2}`, callback);
      return () => {
        this.messageBus.send("OBR_BROADCAST_UNSUBSCRIBE", { channel: channel2 });
        this.messageBus.off(`OBR_BROADCAST_MESSAGE_${channel2}`, callback);
      };
    }
  };
  var BroadcastApi_default = BroadcastApi;

  // node_modules/@owlbear-rodeo/sdk/lib/builders/GenericItemBuilder.js
  var GenericItemBuilder = class {
    constructor(player) {
      this._item = {
        createdUserId: player.id,
        id: v4_default(),
        name: "Item",
        zIndex: Date.now(),
        lastModified: (/* @__PURE__ */ new Date()).toISOString(),
        lastModifiedUserId: player.id,
        locked: false,
        metadata: {},
        position: { x: 0, y: 0 },
        rotation: 0,
        scale: { x: 1, y: 1 },
        type: "ITEM",
        visible: true,
        layer: "POPOVER"
      };
    }
    createdUserId(createdUserId) {
      this._item.createdUserId = createdUserId;
      return this.self();
    }
    id(id) {
      this._item.id = id;
      return this.self();
    }
    name(name) {
      this._item.name = name;
      return this.self();
    }
    description(description) {
      this._item.description = description;
      return this.self();
    }
    lastModified(lastModified) {
      this._item.lastModified = lastModified;
      return this.self();
    }
    zIndex(zIndex) {
      this._item.zIndex = zIndex;
      return this.self();
    }
    lastModifiedUserId(lastModifiedUserId) {
      this._item.lastModifiedUserId = lastModifiedUserId;
      return this.self();
    }
    locked(locked) {
      this._item.locked = locked;
      return this.self();
    }
    metadata(metadata) {
      this._item.metadata = metadata;
      return this.self();
    }
    position(position) {
      this._item.position = position;
      return this.self();
    }
    rotation(rotation) {
      this._item.rotation = rotation;
      return this.self();
    }
    scale(scale) {
      this._item.scale = scale;
      return this.self();
    }
    visible(visible) {
      this._item.visible = visible;
      return this.self();
    }
    attachedTo(attachedTo) {
      this._item.attachedTo = attachedTo;
      return this.self();
    }
    layer(layer) {
      this._item.layer = layer;
      return this.self();
    }
    disableHit(disable) {
      this._item.disableHit = disable;
      return this.self();
    }
    disableAutoZIndex(disable) {
      this._item.disableAutoZIndex = disable;
      return this.self();
    }
    disableAttachmentBehavior(disable) {
      this._item.disableAttachmentBehavior = disable;
      return this.self();
    }
    self() {
      return this;
    }
  };

  // node_modules/@owlbear-rodeo/sdk/lib/builders/ImageBuilder.js
  var ImageBuilder = class extends GenericItemBuilder {
    constructor(player, image2, grid) {
      super(player);
      this._image = image2;
      this._grid = grid;
      this._item.name = "Image";
      this._text = {
        richText: [
          {
            type: "paragraph",
            children: [{ text: "" }]
          }
        ],
        plainText: "",
        style: {
          padding: 8,
          fontFamily: "Roboto",
          fontSize: 24,
          fontWeight: 400,
          textAlign: "CENTER",
          textAlignVertical: "BOTTOM",
          fillColor: "white",
          fillOpacity: 1,
          strokeColor: "white",
          strokeOpacity: 1,
          strokeWidth: 0,
          lineHeight: 1.5
        },
        type: "PLAIN",
        width: "AUTO",
        height: "AUTO"
      };
      this._textItemType = "LABEL";
    }
    text(text) {
      this._text = text;
      return this.self();
    }
    textItemType(textItemType) {
      this._textItemType = textItemType;
      return this.self();
    }
    textWidth(width) {
      this._text.width = width;
      return this.self();
    }
    textHeight(height) {
      this._text.height = height;
      return this.self();
    }
    richText(richText) {
      this._text.richText = richText;
      return this.self();
    }
    plainText(plainText2) {
      this._text.plainText = plainText2;
      return this.self();
    }
    textType(textType) {
      this._text.type = textType;
      return this.self();
    }
    textPadding(padding) {
      this._text.style.padding = padding;
      return this.self();
    }
    fontFamily(fontFamily) {
      this._text.style.fontFamily = fontFamily;
      return this.self();
    }
    fontSize(fontSize) {
      this._text.style.fontSize = fontSize;
      return this.self();
    }
    fontWeight(fontWeight) {
      this._text.style.fontWeight = fontWeight;
      return this.self();
    }
    textAlign(textAlign) {
      this._text.style.textAlign = textAlign;
      return this.self();
    }
    textAlignVertical(textAlignVertical) {
      this._text.style.textAlignVertical = textAlignVertical;
      return this.self();
    }
    textFillColor(fillColor) {
      this._text.style.fillColor = fillColor;
      return this.self();
    }
    textFillOpacity(fillOpacity) {
      this._text.style.fillOpacity = fillOpacity;
      return this.self();
    }
    textStrokeColor(strokeColor) {
      this._text.style.strokeColor = strokeColor;
      return this.self();
    }
    textStrokeOpacity(strokeOpacity) {
      this._text.style.strokeOpacity = strokeOpacity;
      return this.self();
    }
    textStrokeWidth(strokeWidth) {
      this._text.style.strokeWidth = strokeWidth;
      return this.self();
    }
    textLineHeight(lineHeight) {
      this._text.style.lineHeight = lineHeight;
      return this.self();
    }
    build() {
      return Object.assign(Object.assign({}, this._item), { type: "IMAGE", image: this._image, grid: this._grid, text: this._text, textItemType: this._textItemType });
    }
  };

  // node_modules/js-base64/base64.mjs
  var _TD = typeof TextDecoder === "function" ? new TextDecoder("utf-8", { ignoreBOM: true }) : void 0;
  var _TE = typeof TextEncoder === "function" ? new TextEncoder() : void 0;
  var b64ch = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  var b64chs = Array.prototype.slice.call(b64ch);
  var b64tab = ((a) => {
    let tab = {};
    a.forEach((c, i) => tab[c] = i);
    return tab;
  })(b64chs);
  var b64re = /^(?:[A-Za-z\d+\/]{4})*?(?:[A-Za-z\d+\/]{2}(?:==)?|[A-Za-z\d+\/]{3}=?)?$/;
  var _fromCC = String.fromCharCode.bind(String);
  var _tidyB64 = (s) => s.replace(/[^A-Za-z0-9\+\/]/g, "");
  var btoaPolyfill = (bin) => {
    let u32, c0, c1, c2, asc = "";
    const pad = bin.length % 3;
    for (let i = 0; i < bin.length; ) {
      if ((c0 = bin.charCodeAt(i++)) > 255 || (c1 = bin.charCodeAt(i++)) > 255 || (c2 = bin.charCodeAt(i++)) > 255)
        throw new TypeError("invalid character found");
      u32 = c0 << 16 | c1 << 8 | c2;
      asc += b64chs[u32 >> 18 & 63] + b64chs[u32 >> 12 & 63] + b64chs[u32 >> 6 & 63] + b64chs[u32 & 63];
    }
    return pad ? asc.slice(0, pad - 3) + "===".substring(pad) : asc;
  };
  var _btoa = typeof btoa === "function" ? (bin) => btoa(bin) : btoaPolyfill;
  var _fromUint8Array = typeof Uint8Array.prototype.toBase64 === "function" ? Function.prototype.call.bind(Uint8Array.prototype.toBase64) : (u8a) => {
    const maxargs = 4096;
    let strs = [];
    for (let i = 0, l = u8a.length; i < l; i += maxargs) {
      strs.push(_fromCC.apply(null, u8a.subarray(i, i + maxargs)));
    }
    return _btoa(strs.join(""));
  };
  var re_btou = /[\xC0-\xDF][\x80-\xBF]|[\xE0-\xEF][\x80-\xBF]{2}|[\xF0-\xF7][\x80-\xBF]{3}/g;
  var cb_btou = (cccc) => {
    switch (cccc.length) {
      case 4:
        var cp = (7 & cccc.charCodeAt(0)) << 18 | (63 & cccc.charCodeAt(1)) << 12 | (63 & cccc.charCodeAt(2)) << 6 | 63 & cccc.charCodeAt(3), offset = cp - 65536;
        return _fromCC((offset >>> 10) + 55296) + _fromCC((offset & 1023) + 56320);
      case 3:
        return _fromCC((15 & cccc.charCodeAt(0)) << 12 | (63 & cccc.charCodeAt(1)) << 6 | 63 & cccc.charCodeAt(2));
      default:
        return _fromCC((31 & cccc.charCodeAt(0)) << 6 | 63 & cccc.charCodeAt(1));
    }
  };
  var btou = (b) => b.replace(re_btou, cb_btou);
  var atobPolyfill = (asc) => {
    asc = asc.replace(/\s+/g, "");
    if (!b64re.test(asc))
      throw new TypeError("malformed base64.");
    asc += "==".slice(2 - (asc.length & 3));
    let u24, r1, r2;
    let binArray = [];
    for (let i = 0; i < asc.length; ) {
      u24 = b64tab[asc.charAt(i++)] << 18 | b64tab[asc.charAt(i++)] << 12 | (r1 = b64tab[asc.charAt(i++)]) << 6 | (r2 = b64tab[asc.charAt(i++)]);
      if (r1 === 64) {
        binArray.push(_fromCC(u24 >> 16 & 255));
      } else if (r2 === 64) {
        binArray.push(_fromCC(u24 >> 16 & 255, u24 >> 8 & 255));
      } else {
        binArray.push(_fromCC(u24 >> 16 & 255, u24 >> 8 & 255, u24 & 255));
      }
    }
    return binArray.join("");
  };
  var _atob = typeof atob === "function" ? (asc) => atob(_tidyB64(asc)) : atobPolyfill;
  var _toUint8Array = typeof Uint8Array.fromBase64 === "function" ? (a) => Uint8Array.fromBase64(a) : (a) => {
    const bin = _atob(a), l = bin.length, u8a = new Uint8Array(l);
    for (let i = 0; i < l; i++)
      u8a[i] = bin.charCodeAt(i);
    return u8a;
  };
  var _decode = _TD ? (a) => _TD.decode(_toUint8Array(a)) : (a) => btou(_atob(a));
  var _unURI = (a) => _tidyB64(a.replace(/[-_]/g, (m0) => m0 == "-" ? "+" : "/"));
  var decode = (src) => _decode(_unURI(src));

  // node_modules/@owlbear-rodeo/sdk/lib/common/getDetails.js
  function getDetails() {
    const urlSearchParams = new URLSearchParams(window.location.search);
    const ref = urlSearchParams.get("obrref");
    let origin = "";
    let roomId = "";
    if (ref) {
      const decodedRef = decode(ref);
      const parts = decodedRef.split(" ");
      if (parts.length === 2) {
        origin = parts[0];
        roomId = parts[1];
      }
    }
    return { origin, roomId };
  }

  // node_modules/@owlbear-rodeo/sdk/lib/types/items/Image.js
  function isImage(item) {
    return item.type === "IMAGE";
  }

  // node_modules/@owlbear-rodeo/sdk/lib/types/items/Path.js
  var Command;
  (function(Command2) {
    Command2[Command2["MOVE"] = 0] = "MOVE";
    Command2[Command2["LINE"] = 1] = "LINE";
    Command2[Command2["QUAD"] = 2] = "QUAD";
    Command2[Command2["CONIC"] = 3] = "CONIC";
    Command2[Command2["CUBIC"] = 4] = "CUBIC";
    Command2[Command2["CLOSE"] = 5] = "CLOSE";
  })(Command || (Command = {}));

  // node_modules/@owlbear-rodeo/sdk/lib/index.js
  var details = getDetails();
  var messageBus = new MessageBus_default(details.origin, details.roomId);
  var viewportApi = new ViewportApi_default(messageBus);
  var playerApi = new PlayerApi_default(messageBus);
  var partyApi = new PartyApi_default(messageBus);
  var notificationApi = new NotificationApi_default(messageBus);
  var sceneApi = new SceneApi_default(messageBus);
  var contextMenuApi = new ContextMenuApi_default(messageBus);
  var toolApi = new ToolApi_default(messageBus);
  var popoverApi = new PopoverApi_default(messageBus);
  var modalApi = new ModalApi_default(messageBus);
  var actionApi = new ActionApi_default(messageBus);
  var interactionApi = new InteractionApi_default(messageBus);
  var roomApi = new RoomApi_default(messageBus);
  var themeApi = new ThemeApi_default(messageBus);
  var assetsApi = new AssetsApi_default(messageBus);
  var broadcastApi = new BroadcastApi_default(messageBus);
  var OBR = {
    onReady: (callback) => {
      if (messageBus.ready) {
        callback();
      } else {
        messageBus.once("OBR_READY", () => callback());
      }
    },
    get isReady() {
      return messageBus.ready;
    },
    viewport: viewportApi,
    player: playerApi,
    party: partyApi,
    notification: notificationApi,
    scene: sceneApi,
    contextMenu: contextMenuApi,
    tool: toolApi,
    popover: popoverApi,
    modal: modalApi,
    action: actionApi,
    interaction: interactionApi,
    room: roomApi,
    theme: themeApi,
    assets: assetsApi,
    broadcast: broadcastApi,
    /** True if the current site is embedded in an instance of Owlbear Rodeo */
    isAvailable: Boolean(details.origin)
  };
  function buildImage(image2, grid) {
    return new ImageBuilder(playerApi, image2, grid);
  }
  var lib_default = OBR;

  // src/shared/protocol.ts
  var DEFAULT_PORT = 27190;

  // src/extension/common.ts
  var EXT_ID = "com.gizmo73.obsidian-bestiary";
  var TOKEN_KEY = `${EXT_ID}/creature`;
  var LABEL_KEY = `${EXT_ID}/hp-label`;
  var MENU_ID = `${EXT_ID}/menu`;
  var PC_KEY = `${EXT_ID}/pc`;
  var COMBAT_KEY = `${EXT_ID}/combat`;
  var ORDER_KEY = `${EXT_ID}/order`;
  var THEATRE_KEY = `${EXT_ID}/theatre`;
  var THEATRE_ORDER_KEY = `${EXT_ID}/theatre-order`;
  var RING_KEY = `${EXT_ID}/turn-ring`;
  var asset = (file) => new URL(file, location.href).href;
  function clean(value) {
    if (Array.isArray(value)) return value.map(clean);
    if (value && typeof value === "object") {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (v !== void 0 && v !== null) out[k] = clean(v);
      }
      return out;
    }
    return value;
  }
  function makeWriteGuard(max = 3, windowMs = 5e3) {
    const writes = /* @__PURE__ */ new Map();
    return (id) => {
      const now = Date.now();
      const recent = (writes.get(id) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= max) {
        writes.set(id, recent);
        return false;
      }
      recent.push(now);
      writes.set(id, recent);
      return true;
    };
  }
  function readCreature(metadata) {
    const c = metadata[TOKEN_KEY];
    return c && typeof c.name === "string" ? c : null;
  }
  function setLabel(text, value) {
    text.plainText = value;
    text.richText = [{ type: "paragraph", children: [{ text: value }] }];
  }
  async function changeCreatures(ids, change) {
    if (!ids.length) return;
    await lib_default.scene.items.updateItems(ids, (drafts) => {
      for (const d of drafts) {
        const c = readCreature(d.metadata);
        if (c) d.metadata[TOKEN_KEY] = clean(change(c, d));
      }
    });
  }
  function readPc(metadata) {
    const pc = metadata[PC_KEY];
    return pc && typeof pc.name === "string" ? pc.name : null;
  }
  function readCombat(metadata) {
    const c = metadata[COMBAT_KEY];
    return { ...EMPTY_COMBAT, ...c ?? {} };
  }
  function readOrder(metadata) {
    return metadata[ORDER_KEY] ?? null;
  }
  var esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var labelOf = (item) => isImage(item) ? item.text?.plainText ?? "" : "";
  function plateName(plate, creature) {
    const p = plate.trim();
    const base = withoutNumber(p).trim();
    if (!base || /^#\d*$/.test(base) || matchKey(base) === matchKey(creature)) return void 0;
    return p;
  }
  function combatTokens(items) {
    const monsters = [];
    const pcs = [];
    for (const item of items) {
      const c = readCreature(item.metadata);
      if (c) {
        monsters.push({ id: item.id, creature: c.name, n: c.n, mod: c.init, hp: c.hp, maxHp: c.maxHp, visible: item.visible, shown: labelOf(item), plate: plateName(labelOf(item), c.name) });
        continue;
      }
      const pc = readPc(item.metadata);
      if (pc) pcs.push({ id: item.id, pc, visible: item.visible });
    }
    return { monsters, pcs };
  }
  function usedNumbers(items, creature, except = /* @__PURE__ */ new Set()) {
    const out = [];
    for (const item of items) {
      if (except.has(item.id)) continue;
      const c = readCreature(item.metadata);
      if (c && c.name === creature && c.n) out.push(c.n);
    }
    return out;
  }
  function creatureFromEntry(entry, own = {}) {
    const max = own.hp ?? (getUseMaxHp() ? entry.maxHp : null) ?? entry.hp ?? 1;
    return clean({ name: entry.name, hp: max, maxHp: max, ac: own.ac ?? entry.ac, init: own.mod ?? entry.init });
  }
  function readText(key) {
    try {
      return localStorage.getItem(`obsidian-bestiary:${key}`);
    } catch {
      return null;
    }
  }
  function writeText(key, value) {
    try {
      if (value === null) localStorage.removeItem(`obsidian-bestiary:${key}`);
      else localStorage.setItem(`obsidian-bestiary:${key}`, value);
    } catch {
    }
  }
  function read(key) {
    try {
      return JSON.parse(readText(key) ?? "null");
    } catch {
      return null;
    }
  }
  var write = (key, value) => writeText(key, JSON.stringify(value));
  var parsedIndex = null;
  function loadIndex() {
    const text = readText("index");
    if (parsedIndex?.text !== text) parsedIndex = { text, index: read("index") };
    return parsedIndex.index;
  }
  var loadParties = () => read("parties");
  var loadEncounters = () => read("encounters");
  var getLastParty = () => readText("last-party");
  var setLastParty = (name) => writeText("last-party", name || null);
  function getUnticked(party) {
    const members = read("unticked-members")?.[party];
    return Array.isArray(members) ? members : [];
  }
  function setUnticked(party, members) {
    const all = read("unticked-members") ?? {};
    if (members.length) all[party] = members;
    else delete all[party];
    write("unticked-members", all);
  }
  var getSectionOpen = (id) => read(`open:${id}`) === 1;
  var setSectionOpen = (id, open) => write(`open:${id}`, open ? 1 : 0);
  var getUseMaxHp = () => read("max-hp") === 1;
  var setUseMaxHp = (on2) => write("max-hp", on2 ? 1 : 0);
  var PANEL_WIDTH = 360;
  function getPanelWidth() {
    const width = Number(read("panel-width"));
    return width > PANEL_WIDTH ? width : PANEL_WIDTH;
  }
  var setPanelWidth = (width) => write("panel-width", width);
  function getPort() {
    const port = Number(read("port"));
    return Number.isInteger(port) && port > 0 ? port : DEFAULT_PORT;
  }
  var setPort = (port) => write("port", port);
  function openChannel(onMessage2) {
    const channel2 = new BroadcastChannel("obsidian-bestiary");
    channel2.onmessage = (e) => onMessage2(e.data);
    return {
      post: (msg) => channel2.postMessage(msg),
      close: () => channel2.close()
    };
  }

  // src/extension/panel/bus.ts
  var handler = () => void 0;
  var onMessage = (fn) => handler = fn;
  var channel = openChannel((msg) => handler(msg));

  // src/shared/hp.ts
  function parseHpInput(input) {
    const s = input.trim().toLowerCase().replace(/\s+/g, "");
    if (!s) return null;
    let m = /^(?:max|m)=?(\d+)$/.exec(s);
    if (m) return { kind: "max", amount: Number(m[1]) };
    m = /^=(-?\d+)$/.exec(s);
    if (m) return { kind: "set", amount: Number(m[1]) };
    m = /^\+(\d+)$/.exec(s);
    if (m) return { kind: "heal", amount: Number(m[1]) };
    m = /^-?(\d+)$/.exec(s);
    if (m) return { kind: "damage", amount: Number(m[1]) };
    return null;
  }
  function applyHp(state, op) {
    switch (op.kind) {
      case "damage":
        return { ...state, hp: state.hp - op.amount };
      case "heal":
        return { ...state, hp: Math.min(state.maxHp, Math.max(state.hp, 0) + op.amount) };
      case "set":
        return { ...state, hp: op.amount };
      case "max": {
        const taken = state.maxHp - state.hp;
        const maxHp = Math.max(1, op.amount);
        return { hp: maxHp - taken, maxHp };
      }
    }
  }
  function hpBand(state) {
    if (state.hp <= 0) return "down";
    if (state.hp <= state.maxHp / 2) return "bloodied";
    return "healthy";
  }

  // src/extension/panel/store.ts
  var root = document.getElementById("app");
  var ui = {
    role: "PLAYER",
    status: null,
    parties: loadParties(),
    partyError: "",
    state: { ...EMPTY_COMBAT },
    sceneState: { ...EMPTY_COMBAT },
    /** The map's combat state has been read. Until then `state` is a blank placeholder and must never be written back. */
    sceneLoaded: false,
    theatre: { ...EMPTY_THEATRE },
    theatreOrder: null,
    /** Row whose extra options (players' name, acts twice) are open. */
    openMore: null,
    confirmClear: false,
    confirmBin: null,
    /** Entry whose bring-back choice (full HP or keep HP) is open. */
    confirmRevive: null,
    items: [],
    order: null,
    formOpen: null,
    formDraft: null,
    savingParty: null,
    confirmEnd: false,
    lastPartyApplied: false,
    editingHp: null,
    partyNotice: "",
    inserting: false,
    transferring: false,
    confirmTransfer: false,
    encounters: loadEncounters(),
    encounterId: null,
    encounterNotice: "",
    insertingEncounter: false,
    /** Token images chosen in this panel, over the vault's. null: cleared, so a token on the map doesn't bring it back. */
    chosen: { pc: {}, creature: {} },
    /** Images picked together that matched nobody, in the list they were picked for. */
    spare: null,
    /** What's typed in the "Add creature" box and its count (kept across redraws). */
    addName: "",
    addCount: "1",
    confirmRemove: false,
    /** What's typed in the "save hidden tokens" name box (kept across redraws). */
    saveName: "",
    /** Name the Save hidden button is armed to overwrite, if any. */
    confirmOverwrite: null,
    hpError: ""
  };
  var renderer = () => void 0;
  var setRenderer = (fn) => renderer = fn;
  var render = () => renderer();
  var entries = () => {
    const { monsters, pcs } = ui.theatre.active ? theatreTokens(ui.theatre) : combatTokens(ui.items);
    return buildEntries(monsters, pcs, ui.state);
  };
  var combatantOf = (entry) => ui.theatre.combatants.find((c) => c.id === entry.tokens[0]?.id);
  var findParty = (name) => ui.parties?.parties.find((p) => p.name === name);
  function selectedMembers() {
    const out = new Set(ui.state.party ? getUnticked(ui.state.party) : []);
    return ui.state.members.filter((m) => !out.has(m));
  }

  // src/extension/assets.ts
  function describeError(err) {
    if (err instanceof Error) return err.message;
    if (typeof err === "string") return err;
    const message = err?.message ?? err?.error;
    if (typeof message === "string") return message;
    try {
      return JSON.stringify(err) ?? String(err);
    } catch {
      return String(err);
    }
  }
  var plainText = (text) => text?.plainText ?? "";
  function toArt(d) {
    return {
      name: d.name,
      image: { url: d.image.url, mime: d.image.mime, width: d.image.width, height: d.image.height },
      grid: { dpi: d.grid.dpi, offset: { x: d.grid.offset.x, y: d.grid.offset.y } },
      scale: { x: d.scale.x, y: d.scale.y },
      rotation: d.rotation,
      text: d.text,
      textItemType: d.textItemType,
      description: d.description
    };
  }
  function artFromItem(item) {
    return toArt({ ...item, type: "CHARACTER" });
  }
  async function pickImages(search, multiple = true, prompt) {
    let note = null;
    if (prompt) note = await lib_default.notification.show(prompt, "INFO").catch(() => null);
    try {
      return await pickImagesInner(search, multiple);
    } finally {
      if (note) await lib_default.notification.close(note).catch(() => void 0);
    }
  }
  async function pickImagesInner(search, multiple) {
    const attempts = [
      () => lib_default.assets.downloadImages(multiple, search || void 0, "CHARACTER"),
      () => lib_default.assets.downloadImages(multiple),
      () => lib_default.assets.downloadImages()
    ];
    let error = "";
    for (const attempt of attempts) {
      try {
        return { picks: await attempt() ?? [] };
      } catch (err) {
        error = describeError(err);
        console.warn("[obsidian-bestiary] asset picker failed:", err);
      }
    }
    return { picks: [], error };
  }
  async function tokenSize(art) {
    const dpi = await lib_default.scene.grid.getDpi();
    return art.image.width / art.grid.dpi * dpi * Math.abs(art.scale.x);
  }
  async function viewCentre() {
    const [w, h] = await Promise.all([lib_default.viewport.getWidth(), lib_default.viewport.getHeight()]);
    return lib_default.viewport.inverseTransformPoint({ x: w / 2, y: h / 2 });
  }
  function buildToken(art, position, metadata, visible = true) {
    let b = buildImage(art.image, art.grid).name(art.name).scale(art.scale).rotation(art.rotation).layer("CHARACTER").position(position).visible(visible).metadata(metadata);
    if (art.text) b = b.text(art.text);
    if (art.textItemType) b = b.textItemType(art.textItemType);
    if (art.description) b = b.description(art.description);
    return b.build();
  }

  // src/shared/party.ts
  function matchPicks(picks, members) {
    const matched = /* @__PURE__ */ new Map();
    const used = /* @__PURE__ */ new Set();
    const keysOf = (p) => [p.name, p.label ?? ""].map(matchKey).filter(Boolean);
    for (const member of members) {
      const key = matchKey(member);
      const i = picks.findIndex((p, idx) => !used.has(idx) && keysOf(p).includes(key));
      if (i !== -1) {
        matched.set(member, i);
        used.add(i);
      }
    }
    for (const member of members) {
      if (matched.has(member)) continue;
      const key = matchKey(member);
      const candidates = picks.map((p, idx) => ({ idx, keys: keysOf(p) })).filter(({ idx, keys }) => !used.has(idx) && keys.some((k) => k.startsWith(key) || key.startsWith(k)));
      if (candidates.length === 1) {
        matched.set(member, candidates[0].idx);
        used.add(candidates[0].idx);
      }
    }
    const unmatched = picks.map((_, i) => i).filter((i) => !used.has(i));
    return { matched, unmatched };
  }
  function rowPositions(center, count, spacing) {
    return Array.from({ length: count }, (_, i) => ({ x: center.x + (i - (count - 1) / 2) * spacing, y: center.y }));
  }

  // src/shared/tokensize.ts
  function footprint(art) {
    return art.image.width / art.grid.dpi * Math.abs(art.scale.x);
  }
  function fitToSquares(art, squares) {
    const have = footprint(art);
    if (squares <= 1 || !have || Math.abs(have - squares) < 0.02) return art;
    const factor = squares / have;
    return { ...art, scale: { x: art.scale.x * factor, y: art.scale.y * factor } };
  }
  var sitsOnCorners = (squares) => squares % 2 === 0;

  // src/extension/placeholder.ts
  var FILE = "placeholder-token.png";
  function placeholderArt(name) {
    const image2 = { url: asset(FILE), mime: "image/png", width: 300, height: 300 };
    const grid = { dpi: 300, offset: { x: 150, y: 150 } };
    const { text, textItemType } = buildImage(image2, grid).build();
    setLabel(text, name);
    return { name, image: image2, grid, scale: { x: 1, y: 1 }, rotation: 0, text, textItemType };
  }
  var isPlaceholder = (item) => !!item.image?.url?.endsWith(`/${FILE}`);
  var hasOwnImage = (item) => isImage(item) && !!item.image?.url && !isPlaceholder(item);
  function placeholderFor(item) {
    if (!isImage(item) || !isPlaceholder(item)) return null;
    const pc = readPc(item.metadata);
    if (pc) return { kind: "pc", name: pc };
    const creature = readCreature(item.metadata);
    if (creature?.reskin) return null;
    return { kind: "creature", name: creature?.name ?? item.name };
  }
  var guard = makeWriteGuard();
  async function dressPlaceholders(items, lookup) {
    const found = /* @__PURE__ */ new Map();
    for (const item of items) {
      const target = placeholderFor(item);
      const image2 = target && lookup(target);
      if (image2 && guard(item.id)) found.set(item.id, fitToSquares(image2.art, image2.squares));
    }
    if (!found.size) return;
    await lib_default.scene.items.updateItems([...found.keys()], (drafts) => {
      for (const d of drafts) {
        const art = found.get(d.id);
        if (!art || !isImage(d)) continue;
        d.image = { ...art.image };
        d.grid = { dpi: art.grid.dpi, offset: { ...art.grid.offset } };
        d.scale = { ...art.scale };
        d.rotation = art.rotation;
      }
    });
  }

  // src/shared/encounter.ts
  function encounterFromTokens(names, name, now = Date.now()) {
    const counts = /* @__PURE__ */ new Map();
    for (const n of names) if (n.trim()) counts.set(n, (counts.get(n) ?? 0) + 1);
    if (!counts.size) return null;
    return {
      id: `map:${now}`,
      name: name.trim() || `Map encounter ${new Date(now).toISOString().slice(0, 10)}`,
      from: "Owlbear map",
      creatures: [...counts].map(([n, count]) => ({ name: n, count })),
      addedAt: now
    };
  }
  function summarize(creatures) {
    return creatures.map((c) => c.count > 1 ? `${c.name} \xD7${c.count}` : c.name).join(", ");
  }

  // src/shared/search.ts
  var words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  var BestiarySearch = class {
    constructor(entries2) {
      __publicField(this, "items");
      this.items = entries2.map((entry) => ({ entry, key: matchKey(entry.name), words: words(entry.name) })).sort((a, b) => a.entry.name.localeCompare(b.entry.name));
    }
    get size() {
      return this.items.length;
    }
    /** Exact match on the loose key ("Kuo Toa" finds "Kuo-Toa"). */
    find(name) {
      const key = matchKey(name);
      return this.items.find((i) => i.key === key)?.entry ?? null;
    }
    search(query, limit = 8) {
      const q = matchKey(query);
      if (!q) return this.items.slice(0, limit).map((i) => i.entry);
      const qWords = words(query);
      const scored = [];
      for (const item of this.items) {
        let score;
        if (item.key === q) score = 0;
        else if (item.key.startsWith(q)) score = 1;
        else if (qWords.length && qWords.every((w) => item.words.some((nw) => nw.startsWith(w)))) score = 2;
        else if (item.key.includes(q)) score = 3;
        else if (isSubsequence(q, item.key)) score = 4;
        else continue;
        scored.push({ item, score });
      }
      scored.sort(
        (a, b) => a.score - b.score || a.item.entry.name.length - b.item.entry.name.length || a.item.entry.name.localeCompare(b.item.entry.name)
      );
      return scored.slice(0, limit).map((s) => s.item.entry);
    }
  };
  function isSubsequence(needle, hay) {
    let i = 0;
    for (let j = 0; j < hay.length && i < needle.length; j++) if (hay[j] === needle[i]) i++;
    return i === needle.length;
  }

  // src/extension/insert.ts
  async function insertCreatures(specs, opts) {
    const result = { placed: [], plain: [], ids: [] };
    const items = await lib_default.scene.items.getItems();
    const art = { ...opts.art };
    const learned = {};
    const rows = specs.filter((s) => s.count > 0).map((s) => {
      const entry = opts.search?.find(s.name) ?? null;
      return { spec: s, entry, key: entry?.name ?? s.name };
    });
    for (const item of items) {
      const c = readCreature(item.metadata);
      if (c && !c.reskin && art[c.name] === void 0 && hasOwnImage(item)) learned[c.name] = art[c.name] = artFromItem(item);
    }
    if (Object.keys(learned).length) opts.saveArt(learned);
    if (!rows.length) return result;
    result.plain = [...new Set(rows.filter((r) => !art[r.key]).map((r) => r.key))];
    const dpi = await lib_default.scene.grid.getDpi();
    const centre = await viewCentre();
    const fitted = new Map(rows.map((r) => [r.key, fitToSquares(art[r.key] ?? placeholderArt(r.key), r.entry?.size ?? 1)]));
    const sizes = await Promise.all(rows.map((r) => tokenSize(fitted.get(r.key))));
    const rowHeights = sizes.map((s) => Math.max(dpi, s));
    const total = rowHeights.reduce((a, b) => a + b, 0);
    let y = centre.y - total / 2;
    const tokens = [];
    const linkedIds = [];
    for (const [i, { spec, entry, key }] of rows.entries()) {
      const spacing = rowHeights[i];
      const rowY = y + spacing / 2;
      y += spacing;
      const numbers = entry ? nextNumbers(usedNumbers(items, entry.name), spec.count) : [];
      for (let k = 0; k < spec.count; k++) {
        const x = centre.x + (k - (spec.count - 1) / 2) * spacing;
        const corners = sitsOnCorners(entry?.size ?? 1);
        const position = await lib_default.scene.grid.snapPosition({ x, y: rowY }, 1, corners, !corners);
        let metadata = {};
        if (entry) {
          metadata = { [TOKEN_KEY]: clean({ ...creatureFromEntry(entry, spec), n: numbers[k] }) };
        }
        const token = buildToken(fitted.get(key), position, metadata, !opts.hidden);
        if (entry) linkedIds.push(token.id);
        tokens.push(token);
      }
      result.placed.push({ name: key, count: spec.count, linked: !!entry });
    }
    await lib_default.scene.items.addItems(tokens);
    result.ids = tokens.map((t) => t.id);
    if (opts.hidden && linkedIds.length) {
      const combat = readCombat(await lib_default.scene.getMetadata());
      const ids = linkedIds.map(tokenEntryId);
      await lib_default.scene.setMetadata({
        [COMBAT_KEY]: clean({ ...combat, held: [.../* @__PURE__ */ new Set([...combat.held, ...ids])], pending: [.../* @__PURE__ */ new Set([...combat.pending ?? [], ...ids])] })
      });
    }
    return result;
  }
  function listCreatures(theatre, specs, search) {
    const unknown = [];
    for (const spec of specs) {
      const entry = search?.find(spec.name);
      if (!entry) {
        unknown.push(spec.name);
        continue;
      }
      theatre = addCombatants(theatre, creatureFromEntry(entry, spec), spec.count);
    }
    return { theatre, unknown };
  }
  function describeInsert(r, hidden, withAdded = true) {
    const parts = [];
    const linked = r.placed.filter((p) => p.linked);
    const unlinked = r.placed.filter((p) => !p.linked);
    const list = (ps) => ps.map((p) => p.count > 1 ? `${p.name} \xD7${p.count}` : p.name).join(", ");
    if (withAdded && linked.length) parts.push(`Added ${list(linked)}${hidden ? " (hidden)" : ""}`);
    if (unlinked.length) parts.push(`${list(unlinked)} placed unlinked (not in your bestiary)`);
    if (withAdded && r.plain.length) parts.push(`no image chosen for ${r.plain.join(", ")} yet: pick one in the Obsidian Bestiary panel`);
    if (!parts.length) return withAdded || !r.placed.length ? "Nothing to add." : "";
    return `${parts.join("; ")}.`;
  }

  // src/extension/panel/icons.ts
  var ICON = {
    eye: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
    eyeOff: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.2M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M2 2l20 20"/></svg>`,
    up: `<svg viewBox="0 0 24 24" width="12" height="10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>`,
    down: `<svg viewBox="0 0 24 24" width="12" height="10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>`,
    skull: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a8 8 0 0 0-8 8c0 2.6 1.2 4.4 3 5.6V20h10v-3.4c1.8-1.2 3-3 3-5.6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11.5" r="1.3"/><circle cx="15" cy="11.5" r="1.3"/><path d="M10 20v-2.5M14 20v-2.5"/></svg>`,
    pencil: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>`,
    revive: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21.8l8.8-8.8a5.2 5.2 0 0 0 0-7.4z"/></svg>`,
    more: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>`,
    swords: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h3l11 11-3 3L3 6z"/><path d="M13 19l6-6M16.5 16.5L21 21"/><path d="M21 3h-3l-4.5 4.5M21 3v3l-4.5 4.5"/><path d="M11 19l-6-6M7.5 16.5L3 21"/></svg>`,
    dice: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg>`
  };

  // src/extension/panel/section.ts
  function section(id, title, hint, body) {
    return `<details class="sec" data-sec="${id}" ${getSectionOpen(id) ? "open" : ""}>
    <summary><span class="sec-title">${esc(title)}</span>${hint ? `<span class="sec-hint">${esc(hint)}</span>` : ""}</summary>
    <div class="sec-body">${body}</div>
  </details>`;
  }

  // src/extension/panel/encounters.ts
  var cached = null;
  function bestiarySearch() {
    const index = loadIndex();
    if (!index) return null;
    if (cached?.version !== index.version) cached = { version: index.version, search: new BestiarySearch(index.creatures) };
    return cached.search;
  }
  var exactCreature = (name) => loadIndex()?.creatures.find((c) => c.name.toLowerCase() === name.trim().toLowerCase()) ?? null;
  var searchBestiary = (query) => bestiarySearch()?.search(query, 6) ?? [];
  function addToTheatre(specs) {
    const { theatre, unknown } = listCreatures(ui.theatre, specs, bestiarySearch());
    ui.encounterNotice = unknown.length ? `Not in your bestiary: ${unknown.join(", ")}.` : "";
    void changeTheatre(theatre);
  }
  async function addToMap(specs) {
    ui.insertingEncounter = true;
    ui.encounterNotice = "";
    render();
    try {
      const result = await insertCreatures(specs, {
        search: bestiarySearch(),
        art: artOf("creature"),
        saveArt: (art) => remember("creature", art),
        hidden: true
      });
      ui.encounterNotice = describeInsert(result, true, false);
      ui.sceneState = readCombat(await lib_default.scene.getMetadata());
      ui.state = ui.sceneState;
    } catch (err) {
      ui.encounterNotice = `Couldn't add them: ${describeError(err)}`;
    } finally {
      ui.insertingEncounter = false;
      render();
    }
  }
  async function addCreature(name, count) {
    if (ui.insertingEncounter) return;
    const known = exactCreature(name);
    if (!known) return;
    const specs = [{ name: known.name, count }];
    if (ui.theatre.active) addToTheatre(specs);
    else await addToMap(specs);
  }
  function currentEncounter() {
    const list = ui.encounters?.encounters ?? [];
    return list.find((e) => e.id === ui.encounterId) ?? list[0];
  }
  async function insertEncounter() {
    const encounter = currentEncounter();
    if (!encounter || ui.insertingEncounter) return;
    if (ui.theatre.active) addToTheatre(encounter.creatures);
    else await addToMap(encounter.creatures);
    if (encounter.party && findParty(encounter.party) && ui.state.party !== encounter.party) await choose(encounter.party);
  }
  function addTokenHtml() {
    const known = ui.theatre.active ? null : exactCreature(ui.addName);
    return known ? tokenRow(creatureTarget(known.name), esc(known.name)) : "";
  }
  function addCreatureHtml() {
    const body = loadIndex() ? `<div class="bar">
      <input id="add-search" type="text" list="add-matches" placeholder="Search your bestiary" value="${esc(ui.addName)}" autocomplete="off" aria-label="Creature to add">
      <datalist id="add-matches"></datalist>
      <input id="add-count" type="number" min="1" max="50" value="${esc(ui.addCount)}" aria-label="How many">
      <button id="add-go" type="button" ${ui.insertingEncounter ? "disabled" : ""} title="${ui.theatre.active ? "Add to the list" : "Put on the map, hidden, linked and held out of the turn order"}">Add</button>
    </div><div id="add-token">${addTokenHtml()}</div>` : `<p class="help">Connect to Obsidian to search your bestiary, or send an encounter from Obsidian.</p>`;
    return section("add", "Add creature", ui.theatre.active ? "to the list" : "to the map", body);
  }
  function encounterTokensHtml(encounter) {
    const counts = /* @__PURE__ */ new Map();
    for (const c of encounter.creatures) {
      const { name } = creatureTarget(c.name);
      counts.set(name, (counts.get(name) ?? 0) + c.count);
    }
    const targets = [...counts.keys()].map((name) => ({ kind: "creature", name }));
    const rows = tokenList("encounter", targets, (t) => esc(summarize([{ name: t.name, count: counts.get(t.name) }])));
    return targets.length > 1 ? `${rows}<div class="bar">${severalButton("encounter")}</div>` : rows;
  }
  function encounterHtml() {
    const mode = ui.theatre.active;
    if (ui.status?.state === "connected" && (ui.status.protocol ?? 1) < 4) {
      return section("encounters", "Encounters", "", `<p class="help">Update Owlbear Bestiary Bridge in Obsidian (with BRAT) to send encounters here.</p>`);
    }
    const list = ui.encounters?.encounters ?? [];
    if (!list.length) {
      return section(
        "encounters",
        "Encounters",
        "none sent",
        `<p class="help">Send encounters from Obsidian with the <b>Send to Owlbear</b> button on an encounter block.</p>${saveHiddenHtml()}`
      );
    }
    const current2 = currentEncounter();
    const from = current2.from ? esc(current2.from) : "";
    return section(
      "encounters",
      "Encounters",
      `${list.length} sent`,
      `<div class="bar">
      <select id="encounter" aria-label="Encounter">${list.map((e) => `<option value="${esc(e.id)}" ${e.id === current2.id ? "selected" : ""}>${esc(e.name)}</option>`).join("")}</select>
      <button id="insert-encounter" type="button" ${ui.insertingEncounter ? "disabled" : ""} title="${mode ? "Add these creatures to the list" : "Put these monsters on the map, hidden"}">${mode ? "Add" : "Insert"}</button>
      <button id="remove-encounter" class="icon danger ${ui.confirmRemove ? "confirm" : ""}" type="button" title="${ui.confirmRemove ? "Click again to delete this encounter from the list" : "Delete from the list"}">${ui.confirmRemove ? "Delete?" : ICON.trash}</button>
    </div>
    ${mode ? `<div class="help enc-summary">${esc(summarize(current2.creatures))}${from && ` \xB7 ${from}`}</div>` : `${encounterTokensHtml(current2)}${from && `<div class="help enc-summary">${from}</div>`}`}${saveHiddenHtml()}`
    );
  }
  var SAVE_PROTOCOL = 6;
  async function saveHiddenAsEncounter(name, replace) {
    if (ui.insertingEncounter) return;
    try {
      const items = await lib_default.scene.items.getItems();
      const names = items.filter((i) => !i.visible).flatMap((i) => readCreature(i.metadata)?.name ?? []);
      const encounter = encounterFromTokens(names, name);
      if (!encounter) {
        ui.encounterNotice = "No hidden, linked tokens on the map to save.";
      } else {
        if (replace) Object.assign(encounter, { id: replace.id, name: replace.name });
        ui.encounterNotice = "";
        ui.encounterId = encounter.id;
        channel.post({ type: "save-encounter", encounter });
      }
    } catch (err) {
      ui.encounterNotice = `Couldn't save: ${describeError(err)}`;
    }
    render();
  }
  function encounterNamed(name) {
    const key = name.trim().toLowerCase();
    return key ? (ui.encounters?.encounters ?? []).find((e) => e.name.trim().toLowerCase() === key) : void 0;
  }
  function saveHiddenHtml() {
    if (ui.theatre.active) return "";
    const ok = ui.status?.state === "connected" && (ui.status.protocol ?? 1) >= SAVE_PROTOCOL;
    const title = ok ? "Save the hidden, linked tokens on the map as an encounter (creature mix only)" : ui.status?.state === "connected" ? "Update Owlbear Bestiary Bridge in Obsidian to save encounters from the map" : "Connect to Obsidian to save encounters";
    const armed = ui.confirmOverwrite !== null && ui.confirmOverwrite === encounterNamed(ui.saveName)?.id;
    return `<div class="bar">
    <input id="save-name" type="text" placeholder="Name for hidden tokens" autocomplete="off" aria-label="Encounter name" value="${esc(ui.saveName)}">
    <button id="save-hidden" type="button" class="${armed ? "danger confirm" : ""}" ${ok && !ui.insertingEncounter ? "" : "disabled"} title="${armed ? "Click again to replace the encounter with this name" : title}">${armed ? "Overwrite?" : "Save hidden"}</button>
  </div>`;
  }

  // src/extension/panel/tokens.ts
  function artOf(kind) {
    return { ...kind === "pc" ? ui.parties?.art : ui.encounters?.art, ...ui.chosen[kind] };
  }
  var artFor = (t) => artOf(t.kind)[t.name] ?? null;
  var creatureTarget = (name) => ({ kind: "creature", name: bestiarySearch()?.find(name)?.name ?? name });
  var pcTarget = (name) => ({ kind: "pc", name });
  function remember(kind, art) {
    if (!Object.keys(art).length) return;
    Object.assign(ui.chosen[kind], art);
    channel.post({ type: kind === "pc" ? "save-art" : "save-creature-art", art });
  }
  function say(kind, text) {
    if (kind === "pc") ui.partyNotice = text;
    else ui.encounterNotice = text;
  }
  async function setArt(changes) {
    for (const kind of ["pc", "creature"]) {
      remember(kind, Object.fromEntries(changes.filter((c) => c.target.kind === kind).map((c) => [c.target.name, c.art])));
    }
    await dressTokens();
    render();
  }
  async function dressTokens() {
    if (!ui.sceneLoaded) return;
    try {
      await dressPlaceholders(ui.items, (target) => {
        const art = artFor(target);
        return art && { art, squares: target.kind === "creature" ? bestiarySearch()?.find(target.name)?.size ?? 1 : 1 };
      });
    } catch (err) {
      console.warn("[obsidian-bestiary] couldn't change a token's image", err);
    }
  }
  var pickerFailed = (error, what) => `Owlbear's token picker didn't open (${error}). Drag ${what} onto the map from your library and link it (right-click \u2192 Statblock & HP): the next Insert remembers its image.`;
  async function choose2(target) {
    say(target.kind, "");
    const { picks, error } = await pickImages(target.name, false, `Choose the token for ${target.name}`);
    if (error) say(target.kind, pickerFailed(error, target.name));
    if (picks[0]) await setArt([{ target, art: toArt(picks[0]) }]);
    else render();
  }
  async function chooseSeveral(list, targets) {
    if (!targets.length) return;
    const names = targets.map((t) => t.name);
    say(targets[0].kind, "");
    ui.spare = null;
    const { picks, error } = await pickImages("", true, `Choose the tokens for ${names.join(", ")}`);
    if (error) say(targets[0].kind, pickerFailed(error, names.join(", ")));
    const { matched, unmatched } = matchPicks(
      picks.map((p) => ({ name: p.name, label: plainText(p.text) })),
      names
    );
    if (unmatched.length) ui.spare = { list, art: unmatched.map((i) => toArt(picks[i])) };
    await setArt(targets.flatMap((target) => matched.has(target.name) ? [{ target, art: toArt(picks[matched.get(target.name)]) }] : []));
  }
  var image = (art) => art ? `<img src="${esc(art.image.url)}" alt="">` : "?";
  function tokenRow(target, label) {
    const art = artFor(target);
    const name = esc(target.name);
    return `<div class="tok" data-kind="${target.kind}" data-name="${name}">
      <button class="thumb tok-pick ${art ? "" : "none"}" type="button" title="${art ? `${name}'s token: ${esc(art.name)}` : `No image yet: ${name} gets a plain token`}">${image(art)}</button>
      <span class="tok-name">${label}</span>
      <button class="tok-pick" type="button" title="Choose ${name}'s token">${art ? "Change" : "Choose"}</button>
      ${art ? `<button class="icon tok-clear" type="button" title="Forget this image: ${name} gets a plain token" aria-label="Forget ${name}'s image">\u2715</button>` : `<span class="icon-spacer"></span>`}
    </div>`;
  }
  function spareHtml(list, targets) {
    if (ui.spare?.list !== list) return "";
    const options = targets.map((t, i) => ({ t, i, blank: !artFor(t) })).sort((a, b) => Number(b.blank) - Number(a.blank)).map(({ t, i, blank }) => `<option value="${i}">${esc(t.name)}${blank ? " (no image)" : ""}</option>`);
    const row = (art, n) => `<div class="tok spare">
      <span class="thumb">${image(art)}</span>
      <span class="tok-name" title="${esc(art.name)}">${esc(art.name)}</span>
      <select class="spare-for" data-spare="${n}" aria-label="Whose token is ${esc(art.name)}?"><option value="">Give to\u2026</option>${options.join("")}</select>
      <button class="icon spare-drop" data-spare="${n}" type="button" title="Leave this one out" aria-label="Leave ${esc(art.name)} out">\u2715</button>
    </div>`;
    return `<div class="help">These names matched nobody. Whose are they?</div>` + ui.spare.art.map(row).join("");
  }
  function tokenList(list, targets, label = (t) => esc(t.name)) {
    return `<div class="toks" data-list="${list}">${targets.map((t) => tokenRow(t, label(t))).join("")}${spareHtml(list, targets)}</div>`;
  }
  var severalButton = (list, enabled = true) => `<button class="tok-several" data-for="${list}" type="button" title="Pick several images together: each goes to whoever its file is named after" ${enabled ? "" : "disabled"}>Pick several</button>`;
  var unique = (targets) => [...new Map(targets.map((t) => [`${t.kind}:${t.name}`, t])).values()];
  function tokensHtml() {
    const theatre = ui.theatre.active;
    const targets = unique(
      theatre ? [...ui.theatre.pcs.map(pcTarget), ...ui.theatre.combatants.map((c) => creatureTarget(c.creature))] : ui.items.flatMap((i) => placeholderFor(i) ?? [])
    );
    if (!targets.length) return "";
    const body = (help) => `<p class="help">${help}</p>${tokenList("tokens", targets)}${targets.length > 1 ? `<div class="bar">${severalButton("tokens")}</div>` : ""}`;
    if (!theatre) return section("plain-tokens", "Plain tokens", targets.map((t) => t.name).join(", "), body("On the map without an image. Choose one and it's swapped in; HP and initiative stay."));
    const blank = targets.filter((t) => !artFor(t)).length;
    return section("tokens", "Tokens for the map", blank ? `${blank} without an image` : "all chosen", body("Used by Move to the map. Anyone without an image gets a plain token."));
  }
  var targetOf = (row) => ({ kind: row.dataset.kind, name: row.dataset.name });
  function shownTargets(list, tickedOnly) {
    const rows = [...document.querySelectorAll(`.toks[data-list="${list}"] .tok[data-name]`)];
    return rows.filter((r) => !tickedOnly || (r.querySelector("input.pick-member")?.checked ?? true)).map(targetOf);
  }
  function wireTokens(scope) {
    scope.querySelectorAll(".tok[data-name]").forEach((row) => {
      row.querySelectorAll(".tok-pick").forEach((b) => b.addEventListener("click", () => void choose2(targetOf(row))));
      row.querySelector(".tok-clear")?.addEventListener("click", () => void setArt([{ target: targetOf(row), art: null }]));
    });
    scope.querySelectorAll(".tok-several").forEach(
      (b) => b.addEventListener("click", () => void chooseSeveral(b.dataset.for, shownTargets(b.dataset.for, true)))
    );
    const drop = (n) => {
      const left = ui.spare.art.filter((_, i) => i !== n);
      ui.spare = left.length ? { ...ui.spare, art: left } : null;
    };
    scope.querySelectorAll(".spare-for").forEach(
      (menu) => menu.addEventListener("change", () => {
        const n = Number(menu.dataset.spare);
        const art = ui.spare?.art[n];
        const target = shownTargets(ui.spare?.list ?? "", false)[Number(menu.value)];
        if (!menu.value || !art || !target) return;
        drop(n);
        void setArt([{ target, art }]);
      })
    );
    scope.querySelectorAll(".spare-drop").forEach(
      (b) => b.addEventListener("click", () => {
        drop(Number(b.dataset.spare));
        render();
      })
    );
  }

  // src/extension/panel/party.ts
  async function syncPartyMembers() {
    if (ui.role !== "GM" || !ui.theatre.active && !ui.sceneLoaded) return;
    if (ui.state.party) {
      const party = findParty(ui.state.party);
      if (party && JSON.stringify(party.members) !== JSON.stringify(ui.state.members)) await save({ members: party.members });
      return;
    }
    const last = getLastParty();
    if (!ui.lastPartyApplied && last && findParty(last)) {
      ui.lastPartyApplied = true;
      await choose(last);
    }
  }
  async function choose(partyName) {
    const party = findParty(partyName);
    setLastParty(party ? party.name : null);
    await save({ party: party?.name ?? null, members: party?.members ?? [] });
  }
  async function insertParty() {
    const members = selectedMembers();
    if (!members.length || ui.inserting) return;
    if (ui.theatre.active) {
      const next = addPcs(ui.theatre, members);
      ui.partyNotice = "";
      await changeTheatre(next);
      return;
    }
    await insertPartyOnMap(members);
  }
  async function insertPartyOnMap(members) {
    let error = "";
    if (!members.length || ui.inserting) return error;
    ui.inserting = true;
    ui.partyNotice = "";
    try {
      const byKey = new Map(members.map((m) => [matchKey(m), m]));
      const present = /* @__PURE__ */ new Set();
      const toLink = [];
      const art = artOf("pc");
      const saved = {};
      const learn = (m, item) => {
        if (art[m] === void 0 && hasOwnImage(item)) saved[m] = art[m] = artFromItem(item);
      };
      for (const item of await lib_default.scene.items.getItems()) {
        const pc = readPc(item.metadata);
        if (pc) {
          const m = byKey.get(matchKey(pc));
          if (m) {
            present.add(m);
            learn(m, item);
          }
          continue;
        }
        if (item.layer !== "CHARACTER" || readCreature(item.metadata)) continue;
        for (const candidate of nameCandidates({ name: item.name, label: labelOf(item) })) {
          const m = byKey.get(matchKey(candidate));
          if (m && !present.has(m)) {
            present.add(m);
            toLink.push({ id: item.id, pc: m });
            learn(m, item);
            break;
          }
        }
      }
      remember("pc", saved);
      const placing = members.filter((m) => !present.has(m)).map((m) => ({ pc: m, art: art[m] ?? placeholderArt(m) }));
      if (toLink.length) {
        const pcFor = new Map(toLink.map((t) => [t.id, t.pc]));
        await lib_default.scene.items.updateItems([...pcFor.keys()], (drafts) => {
          for (const d of drafts) d.metadata[PC_KEY] = { name: pcFor.get(d.id) };
        });
      }
      if (placing.length) {
        const dpi = await lib_default.scene.grid.getDpi();
        const spacing = Math.max(dpi, ...await Promise.all(placing.map((p) => tokenSize(p.art))));
        const center = await viewCentre();
        const spots = await Promise.all(rowPositions(center, placing.length, spacing).map((p) => lib_default.scene.grid.snapPosition(p)));
        const tokens = placing.map(({ pc, art: a }, i) => buildToken(a, spots[i], { [PC_KEY]: { name: pc } }));
        await lib_default.scene.items.addItems(tokens);
      }
    } catch (err) {
      error = describeError(err);
      ui.partyNotice = `Couldn't insert the party: ${error}`;
    } finally {
      ui.inserting = false;
      render();
    }
    return error;
  }

  // src/extension/panel/combat.ts
  async function save(next) {
    if (!ui.theatre.active && !ui.sceneLoaded) return;
    ui.state = { ...ui.state, ...next };
    if (ui.theatre.active) {
      ui.theatre = { ...ui.theatre, combat: ui.state };
      await writeTheatre();
    } else {
      await lib_default.scene.setMetadata({ [COMBAT_KEY]: clean(ui.state) });
    }
    render();
  }
  async function writeTheatre() {
    ui.theatre = { ...ui.theatre, rev: ui.theatre.rev + 1 };
    await lib_default.room.setMetadata({ [THEATRE_KEY]: clean(ui.theatre), [THEATRE_ORDER_KEY]: clean(theatreOrder(ui.theatre)) });
  }
  async function changeTheatre(next) {
    ui.theatre = next;
    ui.state = next.combat;
    await writeTheatre();
    render();
  }
  async function setTheatre(on2) {
    ui.theatre = { ...ui.theatre, active: on2 };
    ui.state = on2 ? ui.theatre.combat : ui.sceneState;
    ui.lastPartyApplied = false;
    await writeTheatre();
    render();
    await syncPartyMembers();
  }
  function creatureNameOf(entry) {
    if (ui.theatre.active) return combatantOf(entry)?.creature ?? null;
    const token = ui.items.find((i) => i.id === entry.tokens[0]?.id);
    return token ? readCreature(token.metadata)?.name ?? null : null;
  }
  async function selectTokens(entry) {
    if (ui.theatre.active) {
      const name = entry ? creatureNameOf(entry) : null;
      if (name) channel.post({ type: "show", name });
      return;
    }
    const ids = entry?.tokens.map((t) => t.id) ?? [];
    if (ids.length) await lib_default.player.select(ids, true);
  }
  function otherFightRunning() {
    const other = ui.theatre.active ? ui.sceneState : ui.theatre.combat;
    if (other.round <= 0) return null;
    return ui.theatre.active ? "The Map fight hasn't ended yet: press End on the Map tab before starting one here." : "The Theatre fight hasn't ended yet: press End on the Theatre tab before starting one here.";
  }
  async function move(dir) {
    const list = entries();
    if (ui.state.round === 0 && dir === 1) {
      const blocked = otherFightRunning();
      if (blocked) {
        ui.hpError = blocked;
        render();
        return;
      }
    }
    ui.hpError = "";
    const next = step(list, ui.state, dir);
    await save(next);
    await selectTokens(list.find((e) => e.id === next.turn));
  }
  async function rollMissing2() {
    await save({ init: rollMissing(entries(), ui.state.init, rollD20) });
  }
  async function rerollMonsters2() {
    await save(rerollMonsters(entries(), ui.state, rollD20));
  }
  async function migrateGroupKeys() {
    if (ui.role !== "GM") return;
    const legacy = (id) => id.startsWith("m:");
    if (!Object.keys(ui.state.init).some(legacy) && !ui.state.held.some(legacy)) return;
    const init = {};
    for (const [id, value] of Object.entries(ui.state.init)) if (!legacy(id)) init[id] = value;
    const held = ui.state.held.filter((id) => !legacy(id));
    for (const e of entries()) {
      if (e.kind !== "monster") continue;
      if (e.init !== null) init[e.id] = e.init;
      if (e.held && !held.includes(e.id)) held.push(e.id);
    }
    const turn = ui.state.turn && legacy(ui.state.turn) ? entries().find((e) => e.group === ui.state.turn)?.id ?? null : ui.state.turn;
    await save({ init, held, turn });
  }
  async function toggleHeld(entry) {
    const held = entry.held ? ui.state.held.filter((id) => id !== entry.id && id !== entry.group) : [...ui.state.held, entry.id];
    if (entry.held && !ui.theatre.active && (ui.state.pending ?? []).includes(entry.id)) await setVisible(entry, true);
    await save(
      entry.held ? { held, pending: (ui.state.pending ?? []).filter((id) => id !== entry.id), downed: (ui.state.downed ?? []).filter((id) => id !== entry.id) } : { held }
    );
  }
  async function setVisible(entry, visible) {
    const ids = entry.tokens.map((t) => t.id);
    if (ids.length) await lib_default.scene.items.updateItems(ids, (drafts) => void drafts.forEach((d) => d.visible = visible));
  }
  async function markDowned(entry) {
    const add = (ids) => [.../* @__PURE__ */ new Set([...ids ?? [], entry.id])];
    if (ui.theatre.active) {
      await save({ held: add(ui.state.held), downed: add(ui.state.downed) });
      return;
    }
    await setVisible(entry, false);
    await save({ held: add(ui.state.held), pending: add(ui.state.pending), downed: add(ui.state.downed) });
  }
  async function bringBack(entry, fullHp) {
    const rest = (ids) => (ids ?? []).filter((id) => id !== entry.id && id !== entry.group);
    if (ui.theatre.active) {
      const c = combatantOf(entry);
      if (fullHp && c) ui.theatre = updateCombatant(ui.theatre, entry.id, { hp: c.maxHp });
    } else {
      if (fullHp) {
        await changeCreatures(entry.tokens.map((t) => t.id), (c) => ({ ...c, hp: c.maxHp }));
      }
      await setVisible(entry, true);
    }
    await save({ held: rest(ui.state.held), pending: rest(ui.state.pending), downed: rest(ui.state.downed) });
  }
  async function addLair() {
    await save({ lair: true });
  }
  async function toggleTwice(entry) {
    const twice = ui.state.twice ?? [];
    await save({ twice: twice.includes(entry.id) ? twice.filter((id) => id !== entry.id) : [...twice, entry.id] });
  }
  async function removeFromCombat(entry, all) {
    if (entry.kind === "event") {
      const gone = removeEntry({ ...EMPTY_THEATRE, combat: ui.state }, entry.id, all).combat;
      await save({ ...gone, lair: false });
      return;
    }
    if (ui.theatre.active) {
      await changeTheatre(removeEntry(ui.theatre, entry.id, all));
      return;
    }
    const turn = removeEntry({ ...EMPTY_THEATRE, combat: ui.state }, entry.id, all).combat.turn;
    try {
      await lib_default.scene.items.deleteItems(entry.tokens.map((t) => t.id));
    } catch {
      ui.hpError = "Couldn't delete the token (is it locked?). It's out of the turn order; delete it by hand.";
    }
    if (turn !== ui.state.turn) await save({ turn });
  }
  function withoutTie(id) {
    const tiebreak = { ...ui.state.tiebreak ?? {} };
    delete tiebreak[id];
    return tiebreak;
  }
  async function applyHpTo(entry, value) {
    const op = parseHpInput(value);
    if (!op) {
      ui.hpError = "Try 7, +5, =20 or max 30";
      return false;
    }
    if (ui.theatre.active) {
      const c = combatantOf(entry);
      if (c) await changeTheatre(updateCombatant(ui.theatre, entry.id, applyHp(c, op)));
      ui.hpError = "";
      return true;
    }
    await changeCreatures(entry.tokens.map((t) => t.id), (c) => ({ ...c, ...applyHp(c, op) }));
    ui.hpError = "";
    return true;
  }

  // src/extension/panel/resize.ts
  var MARGIN = 32;
  var KEY_STEP = 20;
  async function fit(width) {
    const window2 = await lib_default.viewport.getWidth().catch(() => Infinity);
    return Math.round(Math.max(PANEL_WIDTH, Math.min(width, window2 - MARGIN)));
  }
  async function applyPanelWidth() {
    await lib_default.action.setWidth(await fit(getPanelWidth())).catch(() => void 0);
  }
  function addResizeHandle() {
    const handle = document.createElement("div");
    handle.className = "resize";
    handle.tabIndex = 0;
    handle.title = "Drag to change the width. Double-click to reset it.";
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("aria-label", "Panel width");
    document.body.append(handle);
    let wanted = null;
    let busy = false;
    async function resize(width) {
      wanted = width;
      if (busy) return;
      busy = true;
      while (wanted !== null) {
        const next = await fit(wanted);
        wanted = null;
        setPanelWidth(next);
        await lib_default.action.setWidth(next).catch(() => void 0);
      }
      busy = false;
    }
    let grip = null;
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      grip = window.innerWidth - e.clientX;
      handle.setPointerCapture(e.pointerId);
      handle.classList.add("on");
    });
    handle.addEventListener("pointermove", (e) => {
      if (grip !== null) void resize(e.clientX + grip);
    });
    handle.addEventListener("lostpointercapture", () => {
      grip = null;
      handle.classList.remove("on");
    });
    handle.addEventListener("dblclick", () => void resize(PANEL_WIDTH));
    handle.addEventListener("keydown", (e) => {
      const step2 = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[e.key];
      if (!step2) return;
      e.preventDefault();
      void resize((wanted ?? window.innerWidth) + step2);
    });
  }

  // src/extension/panel/transfer.ts
  function transferHtml() {
    const t = ui.theatre;
    if (!t.active || !t.combatants.length && !t.pcs.length) return "";
    const ready = ui.sceneLoaded && !ui.transferring;
    const title = !ui.sceneLoaded ? "Open the scene first" : ui.confirmTransfer ? "Click again to move everything onto this map and clear the Theatre list" : "Put the Theatre fight on the open map";
    return `<div class="bar">
      <button id="transfer" type="button" class="${ui.confirmTransfer ? "danger confirm" : ""}" ${ready ? "" : "disabled"} title="${title}">${ui.transferring ? "Moving\u2026" : ui.confirmTransfer ? "Move?" : "Move to the map"}</button>
    </div>
    <div class="help">Open and tidy the scene first: creatures arrive with their HP and initiative, the party is placed, the turn carries over, and this list is cleared.</div>`;
  }
  async function transferToMap() {
    const t = ui.theatre;
    if (!t.active || ui.transferring || ui.inserting || ui.insertingEncounter) return;
    if (!ui.sceneLoaded) {
      ui.encounterNotice = "Open a scene first.";
      return render();
    }
    if (ui.sceneState.round > 0) {
      ui.encounterNotice = "The Map fight hasn't ended yet: press End on the Map tab first.";
      return render();
    }
    const search = bestiarySearch();
    if (t.combatants.length && !search) {
      ui.encounterNotice = "Connect to Obsidian once so the bestiary is loaded, then move the fight.";
      return render();
    }
    ui.transferring = true;
    ui.encounterNotice = "";
    render();
    let placed = [];
    try {
      if (t.pcs.length) {
        const error = await insertPartyOnMap(t.pcs);
        if (error) {
          ui.encounterNotice = `Nothing moved: ${error}. The Theatre fight is unchanged.`;
          return;
        }
      }
      const groups = /* @__PURE__ */ new Map();
      for (const c of t.combatants) groups.set(c.creature, [...groups.get(c.creature) ?? [], c]);
      for (const list of groups.values()) list.sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
      const before = await lib_default.scene.items.getItems();
      const result = await insertCreatures(
        [...groups].map(([name, list]) => ({ name, count: list.length })),
        {
          search,
          art: artOf("creature"),
          saveArt: (art) => remember("creature", art),
          hidden: false
        }
      );
      placed = result.ids;
      const byToken = /* @__PURE__ */ new Map();
      let at = 0;
      for (const list of groups.values()) for (const c of list) byToken.set(result.ids[at++], c);
      const idMap = new Map([...byToken].map(([tokenId, c]) => [tokenEntryId(c.id), tokenEntryId(tokenId)]));
      const combat = combatForMap(t.combat, idMap);
      const numberFor = /* @__PURE__ */ new Map();
      for (const [name, list] of groups) {
        const canonical = search?.find(name)?.name ?? name;
        const used = new Set(usedNumbers(before, canonical));
        const own = list.flatMap((c) => c.n ?? []);
        if (own.some((n) => used.has(n))) continue;
        const rest = nextNumbers([...used, ...own], list.length - own.length);
        for (const c of list) numberFor.set(c.id, c.n ?? rest.shift());
      }
      const waiting = new Set(combat.held);
      await lib_default.scene.items.updateItems(result.ids, (drafts) => {
        for (const d of drafts) {
          const c = byToken.get(d.id);
          const cur = readCreature(d.metadata);
          if (!c || !cur) continue;
          const label = c.display === void 0 ? c.creature : withoutNumber(c.display);
          d.metadata[TOKEN_KEY] = clean({ ...cur, hp: c.hp, maxHp: c.maxHp, ac: c.ac ?? cur.ac, init: c.mod, n: numberFor.get(c.id) ?? cur.n, label });
          if (waiting.has(tokenEntryId(d.id))) d.visible = false;
        }
      });
      await lib_default.scene.setMetadata({ [COMBAT_KEY]: clean(combat) });
      ui.sceneState = combat;
      ui.theatre = clearTheatre({ ...t, active: false });
      ui.state = ui.sceneState;
      ui.lastPartyApplied = false;
      await writeTheatre();
      ui.encounterNotice = "";
      ui.partyNotice = "";
    } catch (err) {
      if (placed.length) await lib_default.scene.items.deleteItems(placed).catch(() => void 0);
      ui.encounterNotice = `Couldn't move the fight: ${describeError(err)}. The Theatre fight is unchanged.`;
    } finally {
      ui.transferring = false;
      ui.confirmTransfer = false;
      render();
    }
  }

  // src/extension/panel/views.ts
  function playerHtml() {
    const shown = ui.theatreOrder && ui.theatreOrder.round > 0 ? ui.theatreOrder : ui.order;
    const list = shown && shown.round > 0 ? shown.entries : [];
    return `
    <header><h1>Initiative</h1>${shown && shown.round > 0 ? `<span class="round">Round ${shown.round}</span>` : ""}</header>
    ${list.length ? `<ol class="public">${list.map((e) => `<li class="${e.active ? "active" : ""}">${esc(e.name)}</li>`).join("")}</ol>` : `<p class="help">No turn order yet.</p>`}`;
  }
  function connDot() {
    const s = ui.status;
    const cls = !s ? "pending" : s.state === "connected" ? s.error ? "warn" : "ok" : s.state === "offline" ? "fail" : "pending";
    const title = s?.state === "connected" ? `Connected to ${s.vault} \xB7 ${s.creatures ?? 0} creatures` : s?.state === "offline" ? `Not connected to Obsidian: ${s.error ?? ""}` : "Connecting to Obsidian\u2026";
    return `<span class="conn ${cls}" title="${esc(title)}"></span>`;
  }
  function partyOptions() {
    const list = ui.parties?.parties ?? [];
    const opt = (p) => `<option value="${esc(p.name)}" ${p.name === ui.state.party ? "selected" : ""}>${esc(p.name)}</option>`;
    return `<option value="" ${ui.state.party ? "" : "selected"}>No party</option>` + list.map(opt).join("");
  }
  function rowHtml(e, index, all) {
    const up = tiedWith(all, index, -1);
    const down = tiedWith(all, index, 1);
    const tie = up || down ? `<span class="tie">${up ? `<button class="icon move-up" type="button" title="Act before ${esc(all[index - 1].name)}">${ICON.up}</button>` : "<span></span>"}${down ? `<button class="icon move-down" type="button" title="Act after ${esc(all[index + 1].name)}">${ICON.down}</button>` : "<span></span>"}</span>` : `<span class="tie"></span>`;
    const cls = [e.kind, e.id === ui.state.turn && ui.state.round > 0 ? "active" : "", e.held ? "held" : "", e.repeat ? "repeat" : ""].filter(Boolean).join(" ");
    const t = e.tokens[0];
    const monster = e.kind === "monster";
    const spacer = `<span class="icon-spacer"></span>`;
    const combatant = ui.theatre.active && monster && !e.repeat ? combatantOf(e) : void 0;
    const hps = !monster ? `<span class="tag">${e.kind === "event" ? "Lair" : "PC"}</span>` : ui.editingHp === e.id ? `<input class="hp-input" type="text" inputmode="numeric" placeholder="7 \xB7 +5 \xB7 =20" aria-label="Damage or heal ${esc(e.name)}">` : `<button class="chip ${hpBand({ hp: t.hp ?? 0, maxHp: t.maxHp ?? 1 })}" type="button" title="Damage or heal">${t.hp}/${t.maxHp}</button>`;
    const statblock = monster && !e.repeat ? creatureNameOf(e) : null;
    const standIn = statblock && e.name !== statblock && !e.name.startsWith(`${statblock} `) ? ` \xB7 statblock: ${esc(statblock)}` : "";
    const nameTip = e.kind === "event" ? "Acts on count 20" : ui.theatre.active ? `Open the statblock${standIn}` : `Select on the map${standIn}`;
    const own = !e.repeat;
    const binConfirm = ui.confirmBin === e.id;
    const skullCell = monster && own && e.downed ? ui.confirmRevive === e.id ? `<span class="revive-pop"><button class="revive-full" type="button" title="Back in the fight and the token shown, at full HP">Full HP</button><button class="revive-keep" type="button" title="Back in the fight and the token shown, HP as it was">Keep HP</button></span>` : `<button class="icon revive" type="button" title="Bring back into the fight">${ICON.revive}</button>` : monster && own && !e.held ? `<button class="icon skull" type="button" title="Downed: out of the turn order and players' list${ui.theatre.active ? "" : ", token hidden (bring it back later)"}">${ICON.skull}</button>` : spacer;
    const binCell = own && (monster || e.kind === "event" || ui.theatre.active) ? `<button class="icon remove ${binConfirm ? "danger confirm" : ""}" type="button" title="${ui.theatre.active || e.kind === "event" ? "Remove from the list" : binConfirm ? "Click again to delete the token" : "Remove from combat and delete the token"}">${binConfirm ? "Delete?" : ICON.trash}</button>` : spacer;
    const moreCell = monster && own ? `<button class="icon more ${ui.openMore === e.id ? "on" : ""}" type="button" title="More: ${combatant ? "its name, " : ""}acts twice">${ICON.more}</button>` : spacer;
    const moreBox = ui.openMore === e.id && monster && own ? `<div class="more-box">
        ${combatant ? `<label title="Players see this name too. Empty it to go back to ${esc(combatant.creature)}.">Name <input class="name-input" type="text" maxlength="40" value="${esc(e.name)}" placeholder="${esc(combatant.creature)}" aria-label="Name for ${esc(e.name)}"></label>` : ""}
        <label class="opt" title="A solo boss takes a turn at count 20 and another at count 10, wherever it rolled"><input class="twice" type="checkbox" ${(ui.state.twice ?? []).includes(e.id) ? "checked" : ""}> Acts twice a round (counts 20 and 10)</label>
      </div>` : "";
    return `
    <li class="${cls}" data-id="${esc(e.id)}">
      <input class="init" type="number" inputmode="numeric" value="${e.init ?? ""}" placeholder="\u2013" aria-label="Initiative for ${esc(e.name)}" ${e.fixed ? "disabled" : ""}>
      ${tie}
      <button class="name" type="button" title="${nameTip}">${esc(e.name)}</button>
      ${hps}
      ${monster && !e.fixed ? `<button class="icon reroll" type="button" title="Roll d20 ${e.mod >= 0 ? "+" : ""}${e.mod}">${ICON.dice}</button>` : spacer}
      ${own ? `<button class="icon hold" type="button" title="${e.held ? "Not in the fight yet (skipped, hidden from players' list): click to join" : "In the fight: click to hold back"}">${e.held ? ICON.eyeOff : ICON.eye}</button>` : spacer}
      ${skullCell}
      ${binCell}
      ${moreCell}
      ${moreBox}
    </li>`;
  }
  function tabsHtml() {
    const tab = (id, text, on2, tip, round) => {
      const swords = round > 0 ? `<span class="fighting" role="img" aria-label="combat running">${ICON.swords}</span>` : "";
      const title = round > 0 ? `Combat is running here (round ${round}): press End on this tab to finish it` : tip;
      return `<button id="${id}" class="tab ${on2 ? "on" : ""}" role="tab" aria-selected="${on2}" type="button" title="${title}">${text}${swords}</button>`;
    };
    return `<div class="tabs" role="tablist">${tab("tab-map", "Map", !ui.theatre.active, "Tokens on the map are the fight", ui.sceneState.round)}${tab(
      "tab-theatre",
      "Theatre",
      ui.theatre.active,
      "A list of statblocks and characters: no map or tokens needed",
      ui.theatre.combat.round
    )}</div>`;
  }
  function partyHtml() {
    const party = findParty(ui.state.party);
    const theatre = ui.theatre.active;
    const ticked = selectedMembers();
    const box = (m) => `<label class="member"><input type="checkbox" class="pick-member" value="${esc(m)}" ${ticked.includes(m) ? "checked" : ""}> ${esc(m)}</label>`;
    const tip = `Untick anyone who isn't playing: they're left out of ${theatre ? "Add party" : "Insert party"}`;
    const body = `<div class="bar">
      <select id="party" aria-label="Party">${partyOptions()}</select>
      <button id="new-party" type="button" title="New party">New</button>
      ${party ? `<button id="edit-party" type="button" title="Edit party">Edit</button>` : ""}
    </div>
    ${ui.formOpen ? partyFormHtml() : ""}
    ${ui.state.members.length ? `<div class="members pick ${theatre ? "" : "with-tokens"}" title="${tip}">${theatre ? ui.state.members.map(box).join("") : tokenList("party", ui.state.members.map(pcTarget), (t) => box(t.name))}</div>
    <div class="bar">
      <button id="insert-party" type="button" title="${theatre ? "Add the ticked characters to the list" : "Put the ticked characters' tokens on the map, linked"}" ${ui.inserting || !ticked.length ? "disabled" : ""}>${theatre ? "Add party" : "Insert party"}</button>
      ${theatre ? "" : severalButton("party", !!ticked.length)}
    </div>` : ""}`;
    return section("party", "Party", party ? party.name : "none chosen", body);
  }
  function optionsHtml() {
    const s = ui.status;
    const maxHp = `<label class="opt" title="New creatures start on their highest possible HP (needs hit dice in the statblock) instead of the average"><input id="max-hp" type="checkbox" ${getUseMaxHp() ? "checked" : ""}> Max HP for new creatures${getUseMaxHp() && s?.state === "connected" && (s.protocol ?? 1) < 5 ? ` <span class="help">(update Owlbear Bestiary Bridge to use this)</span>` : ""}</label>`;
    const connection = `<div class="opt-conn">
      <div class="sec-sub">Connection</div>
      <p class="help conn-status">${s?.state === "connected" ? `Connected to \u201C${esc(s.vault ?? "")}\u201D \xB7 ${s.creatures ?? 0} creatures${s.syncedAt ? ` \xB7 synced ${new Date(s.syncedAt).toLocaleTimeString()}` : ""}${s.error ? `<br>${esc(s.error)}` : ""}${(s.protocol ?? 1) < 2 ? "<br>Update Owlbear Bestiary Bridge in Obsidian to use parties." : ""}` : s?.state === "offline" ? `Not connected: ${esc(s.error ?? "")}. Is Obsidian open with Owlbear Bestiary Bridge enabled?` : "Connecting\u2026"}</p>
      <div class="bar">
        <button id="reconnect" type="button">Reconnect</button>
        <button id="refresh" type="button" ${s?.state === "connected" ? "" : "disabled"}>Refresh bestiary</button>
      </div>
      <label>Port <input id="port" type="number" min="1024" max="65535" value="${getPort()}"></label>
      <button id="save-port" type="button">Save port</button>
    </div>`;
    const hint = [getUseMaxHp() ? "Max HP on" : "", s?.state === "offline" ? "Not connected" : ""].filter(Boolean).join(" \xB7 ");
    return section("options", "Options", hint, maxHp + connection);
  }
  function gmHtml() {
    const list = entries();
    const started = ui.state.round > 0;
    const theatre = ui.theatre.active;
    const s = ui.status;
    return `
    <header class="gm-head"><h1>Turn order</h1>${connDot()}${tabsHtml()}</header>
    ${s?.state === "offline" ? `<div class="banner">Not connected to Obsidian${s.error && !/not reachable/.test(s.error) ? `: ${esc(s.error)}` : ""}. Is Obsidian open with Owlbear Bestiary Bridge enabled? Linking, HP and turns still work. <button id="banner-reconnect" type="button">Reconnect</button></div>` : ""}
    ${partyHtml()}
    ${ui.partyNotice ? `<div class="notice">${esc(ui.partyNotice)}</div>` : ""}
    ${addCreatureHtml()}
    ${encounterHtml()}
    ${tokensHtml()}
    ${transferHtml()}
    ${ui.encounterNotice ? `<div class="notice">${esc(ui.encounterNotice)}</div>` : ""}
    <div class="section init-title">Initiative${started ? `<span class="round">Round ${ui.state.round}</span>` : ""}</div>
    <div class="bar init-bar">
      <button id="roll" type="button" title="Roll for monsters without a number">Roll</button>
      ${list.some((e) => e.kind === "monster" && e.init !== null) ? `<button id="reroll-all" type="button" title="Roll again for every monster (PC rolls stay)">Reroll</button>` : ""}
      ${started ? `<button id="prev" type="button" title="Previous turn">\u25C0</button>` : ""}
      ${ui.state.lair ? "" : `<button id="lair" type="button" title="Add a lair action at count 20">Lair</button>`}
      <button id="next" class="primary" type="button">${started ? "Next \u25B6" : "Start"}</button>
      ${started || Object.keys(ui.state.init).length ? `<button id="end" type="button">${ui.confirmEnd ? "End combat?" : "End"}</button>` : ""}
    </div>
    ${ui.hpError ? `<div class="error">${esc(ui.hpError)}</div>` : ""}
    ${list.length ? `<ol class="order">${list.map(rowHtml).join("")}</ol>` : theatre ? `<p class="help">Add creatures and characters above to build the order. No map needed.</p>` : `<p class="help">Link tokens (right-click \u2192 <b>Statblock &amp; HP</b>) or insert a party to build the order.</p>`}
    ${theatre && (ui.theatre.combatants.length || ui.theatre.pcs.length) ? `<div class="bar"><button id="clear-theatre" type="button" class="${ui.confirmClear ? "danger confirm" : ""}" title="Empty the list (the party stays selected)">${ui.confirmClear ? "Clear the whole list?" : "Clear list"}</button></div>` : ""}
    ${optionsHtml()}`;
  }
  function partyFormHtml() {
    const editing = ui.formOpen?.editing ? findParty(ui.formOpen.editing) : void 0;
    const members = new Set(ui.formDraft?.checked ?? editing?.members ?? []);
    const known = [.../* @__PURE__ */ new Set([...ui.parties?.pcs ?? [], ...members])].sort((a, b) => a.localeCompare(b));
    return `
    <form id="party-form" class="party-form">
      <input id="party-name" type="text" placeholder="Party name" value="${esc(ui.formDraft?.name ?? editing?.name ?? "")}" ${editing ? "readonly" : ""}>
      <div class="members">${known.length ? known.map(
      (n) => `<label class="member"><input type="checkbox" value="${esc(n)}" ${members.has(n) ? "checked" : ""}> ${esc(n)}</label>`
    ).join("") : `<span class="help">No PCs known yet: add names below.</span>`}</div>
      <input id="party-extra" type="text" placeholder="More names, comma separated" value="${esc(ui.formDraft?.extra ?? "")}">
      ${ui.partyError ? `<div class="error">${esc(ui.partyError)}</div>` : ""}
      <div class="bar">
        <button type="submit" class="primary">Save</button>
        <button id="party-cancel" type="button">Cancel</button>
        ${editing ? `<button id="party-delete" type="button">Delete</button>` : ""}
      </div>
    </form>`;
  }

  // src/extension/panel/wire.ts
  var on = (id, fn) => document.getElementById(id)?.addEventListener("click", fn);
  function twoClicks(isArmed, setArmed, ms, go) {
    if (isArmed()) {
      setArmed(false);
      go();
      return;
    }
    setArmed(true);
    render();
    setTimeout(() => {
      if (isArmed()) {
        setArmed(false);
        render();
      }
    }, ms);
  }
  function wireGm() {
    wireTabsAndSections();
    wireParty();
    wireAdd();
    wireEncounters();
    wireTokens(root);
    wireInitiative();
    root.querySelectorAll("ol.order li").forEach(wireRow);
    wireConnection();
  }
  function wireTabsAndSections() {
    on("tab-map", () => ui.theatre.active && void setTheatre(false));
    on("tab-theatre", () => !ui.theatre.active && void setTheatre(true));
    document.querySelectorAll("details.sec").forEach(
      (d) => d.addEventListener("toggle", () => setSectionOpen(d.dataset.sec ?? "", d.open))
    );
    document.getElementById("max-hp")?.addEventListener("change", (e) => setUseMaxHp(e.target.checked));
  }
  function wireParty() {
    document.getElementById("party")?.addEventListener("change", (e) => void choose(e.target.value));
    document.querySelectorAll("input.pick-member").forEach(
      (box) => box.addEventListener("change", () => {
        if (!ui.state.party) return;
        const ticked = new Set([...document.querySelectorAll("input.pick-member:checked")].map((i) => i.value));
        setUnticked(ui.state.party, ui.state.members.filter((m) => !ticked.has(m)));
        for (const b of document.querySelectorAll("#insert-party, .tok-several[data-for='party']")) b.toggleAttribute("disabled", !ticked.size);
      })
    );
    on("insert-party", () => void insertParty());
    on("new-party", () => {
      ui.formOpen = { editing: null };
      ui.formDraft = null;
      ui.partyError = "";
      render();
    });
    on("edit-party", () => {
      ui.formOpen = { editing: ui.state.party };
      ui.formDraft = null;
      ui.partyError = "";
      render();
    });
    on("party-cancel", () => {
      ui.formOpen = null;
      ui.formDraft = null;
      render();
    });
    on("party-delete", () => {
      if (ui.formOpen?.editing) channel.post({ type: "delete-party", name: ui.formOpen.editing });
      ui.formOpen = null;
      ui.formDraft = null;
      void choose("");
    });
    document.getElementById("party-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("party-name").value.trim();
      const checked = [...document.querySelectorAll("#party-form .member input:checked")].map((i) => i.value);
      const extra = document.getElementById("party-extra").value.split(",").map((s) => s.trim()).filter(Boolean);
      if (!name) {
        ui.partyError = "Give the party a name";
        render();
        return;
      }
      const members = [.../* @__PURE__ */ new Set([...checked, ...extra])];
      ui.savingParty = { name, members };
      channel.post({ type: "save-party", name, members });
    });
  }
  function wireAdd() {
    const search = document.getElementById("add-search");
    if (!search) return;
    const count = document.getElementById("add-count");
    count.addEventListener("input", () => ui.addCount = count.value);
    const fill = () => {
      ui.addName = search.value;
      const token = document.getElementById("add-token");
      if (token) {
        token.innerHTML = addTokenHtml();
        wireTokens(token);
      }
      const list = document.getElementById("add-matches");
      if (list) list.innerHTML = searchBestiary(search.value).map((c) => `<option value="${esc(c.name)}"></option>`).join("");
    };
    const add = () => {
      const typed = search.value.trim();
      const exact = exactCreature(typed);
      if (!exact) {
        const best = searchBestiary(typed)[0];
        if (best) {
          search.value = best.name;
          fill();
          search.focus();
        }
        return;
      }
      const many = Math.max(1, Math.min(50, Math.trunc(Number(count.value)) || 1));
      search.value = "";
      count.value = ui.addCount = "1";
      fill();
      void addCreature(exact.name, many);
    };
    search.addEventListener("input", fill);
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") add();
    });
    on("add-go", add);
  }
  function wireEncounters() {
    on("insert-encounter", () => void insertEncounter());
    on(
      "transfer",
      () => twoClicks(
        () => ui.confirmTransfer,
        (v) => ui.confirmTransfer = v,
        4e3,
        () => void transferToMap()
      )
    );
    document.getElementById("save-name")?.addEventListener("input", (e) => {
      ui.saveName = e.target.value;
      ui.confirmOverwrite = null;
    });
    on("save-hidden", () => {
      const same = encounterNamed(ui.saveName);
      if (!same) return void saveHiddenAsEncounter(ui.saveName);
      twoClicks(
        () => ui.confirmOverwrite === same.id,
        (v) => ui.confirmOverwrite = v ? same.id : null,
        3e3,
        () => void saveHiddenAsEncounter(ui.saveName, same)
      );
    });
    on("remove-encounter", () => {
      const e = currentEncounter();
      if (!e) return;
      twoClicks(
        () => ui.confirmRemove,
        (v) => ui.confirmRemove = v,
        3e3,
        () => {
          ui.encounterNotice = `Removed \u201C${e.name}\u201D from the list.`;
          ui.encounterId = null;
          channel.post({ type: "remove-encounter", id: e.id });
        }
      );
    });
    document.getElementById("encounter")?.addEventListener("change", (e) => {
      ui.encounterId = e.target.value;
      ui.encounterNotice = "";
      render();
    });
  }
  function wireInitiative() {
    on("roll", () => void rollMissing2());
    on("lair", () => void addLair());
    on("reroll-all", () => void rerollMonsters2());
    on("next", () => void move(1));
    on("prev", () => void move(-1));
    on(
      "end",
      () => twoClicks(
        () => ui.confirmEnd,
        (v) => ui.confirmEnd = v,
        4e3,
        () => {
          if (ui.theatre.active) {
            ui.partyNotice = "";
            ui.encounterNotice = "";
            void changeTheatre(clearTheatre(ui.theatre));
            return;
          }
          const waiting = new Set(ui.state.pending ?? []);
          void save({
            round: 0,
            turn: null,
            init: {},
            held: ui.state.held.filter((id) => waiting.has(id)),
            downed: (ui.state.downed ?? []).filter((id) => waiting.has(id)),
            tiebreak: {},
            lair: false
          });
        }
      )
    );
    on(
      "clear-theatre",
      () => twoClicks(
        () => ui.confirmClear,
        (v) => ui.confirmClear = v,
        3e3,
        () => {
          ui.partyNotice = "";
          void changeTheatre(clearTheatre(ui.theatre));
        }
      )
    );
  }
  function wireRow(li) {
    const list = entries();
    const entry = list.find((e) => e.id === li.dataset.id);
    if (!entry) return;
    wireInit(li, entry);
    li.querySelector(".name")?.addEventListener("click", () => void selectTokens(entry));
    li.querySelector(".reroll")?.addEventListener(
      "click",
      () => void save({ init: { ...ui.state.init, [entry.id]: rollD20() + entry.mod }, tiebreak: withoutTie(entry.id) })
    );
    const moveTie = (dir) => {
      const tiebreak = moveInTie(list, ui.state, entry.id, dir);
      if (tiebreak) void save({ tiebreak });
    };
    li.querySelector(".move-up")?.addEventListener("click", () => moveTie(-1));
    li.querySelector(".move-down")?.addEventListener("click", () => moveTie(1));
    li.querySelector(".hold")?.addEventListener("click", () => void toggleHeld(entry));
    li.querySelector(".skull")?.addEventListener("click", () => void markDowned(entry));
    li.querySelector(".revive")?.addEventListener("click", () => twoClicks(() => ui.confirmRevive === entry.id, (v) => ui.confirmRevive = v ? entry.id : null, 5e3, () => void 0));
    const back = (fullHp) => {
      ui.confirmRevive = null;
      void bringBack(entry, fullHp);
    };
    li.querySelector(".revive-full")?.addEventListener("click", () => back(true));
    li.querySelector(".revive-keep")?.addEventListener("click", () => back(false));
    li.querySelector(".remove")?.addEventListener("click", () => {
      if (ui.theatre.active) void removeFromCombat(entry, list);
      else
        twoClicks(
          () => ui.confirmBin === entry.id,
          (v) => ui.confirmBin = v ? entry.id : null,
          3e3,
          () => void removeFromCombat(entry, list)
        );
    });
    wireMore(li, entry);
    wireHp(li, entry);
  }
  function wireInit(li, entry) {
    const input = li.querySelector("input.init");
    input.addEventListener("change", () => {
      const init = { ...ui.state.init };
      const value = input.value.trim();
      if (value === "") delete init[entry.id];
      else if (Number.isFinite(Number(value))) init[entry.id] = Math.trunc(Number(value));
      else return;
      if (init[entry.id] !== ui.state.init[entry.id]) void save({ init, tiebreak: withoutTie(entry.id) });
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") input.blur();
    });
  }
  function wireMore(li, entry) {
    li.querySelector(".more")?.addEventListener("click", () => {
      ui.openMore = ui.openMore === entry.id ? null : entry.id;
      render();
      root.querySelector(`li[data-id="${CSS.escape(entry.id)}"] .name-input`)?.focus();
    });
    li.querySelector(".twice")?.addEventListener("change", () => void toggleTwice(entry));
    const nameInput = li.querySelector(".name-input");
    if (!nameInput) return;
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      const name = nameInput.value.trim();
      nameInput.blur();
      if (keep && name !== entry.name) void changeTheatre(renameCombatant(ui.theatre, entry.id, name));
      else render();
    };
    nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    nameInput.addEventListener("blur", () => finish(true));
  }
  function wireHp(li, entry) {
    li.querySelector(".chip")?.addEventListener("click", () => {
      const creature = creatureNameOf(entry);
      if (creature) channel.post({ type: "show", name: creature });
      ui.editingHp = entry.id;
      ui.hpError = "";
      render();
      root.querySelector(`li[data-id="${CSS.escape(entry.id)}"] .hp-input`)?.focus();
    });
    const hpInput = li.querySelector(".hp-input");
    if (!hpInput) return;
    const close = () => {
      ui.editingHp = null;
      hpInput.blur();
      render();
    };
    hpInput.addEventListener("keydown", async (e) => {
      if (e.key === "Escape") close();
      if (e.key !== "Enter") return;
      if (await applyHpTo(entry, hpInput.value)) close();
      else {
        hpInput.select();
        root.querySelector(".error")?.remove();
        root.querySelector("ol.order")?.insertAdjacentHTML("beforebegin", `<div class="error">${esc(ui.hpError)}</div>`);
      }
    });
    hpInput.addEventListener("blur", () => {
      if (ui.editingHp === entry.id) {
        ui.editingHp = null;
        setTimeout(render, 0);
      }
    });
  }
  function wireConnection() {
    on("reconnect", () => channel.post({ type: "reconnect" }));
    on("banner-reconnect", () => channel.post({ type: "reconnect" }));
    on("refresh", () => channel.post({ type: "refresh-bestiary" }));
    on("save-port", () => {
      const port = Number(document.getElementById("port").value);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) return;
      setPort(port);
      channel.post({ type: "reconnect" });
    });
  }

  // src/extension/theme.ts
  function apply(theme) {
    const root2 = document.documentElement;
    root2.dataset.theme = theme.mode === "LIGHT" ? "light" : "dark";
    root2.style.setProperty("--obr-text", theme.text.primary);
    root2.style.setProperty("--obr-text-2", theme.text.secondary);
    root2.style.setProperty("--obr-primary", theme.primary.main);
    root2.style.setProperty("--obr-paper", theme.background.paper);
  }
  async function followTheme() {
    try {
      apply(await lib_default.theme.getTheme());
      lib_default.theme.onChange(apply);
    } catch {
    }
  }

  // src/extension/popover.ts
  onMessage((msg) => {
    if (msg.type === "status") {
      ui.status = msg.status;
      render();
    } else if (msg.type === "encounters") {
      ui.encounters = msg.payload;
      if (msg.error) ui.encounterNotice = msg.error;
      void dressTokens();
      render();
    } else if (msg.type === "parties") {
      ui.parties = msg.parties;
      ui.partyError = msg.error ?? "";
      if (msg.error && !ui.formOpen) ui.partyNotice = msg.error;
      if (ui.savingParty) {
        const saved = ui.savingParty;
        ui.savingParty = null;
        if (!msg.error) {
          ui.formOpen = null;
          ui.formDraft = null;
          setLastParty(saved.name);
          ui.lastPartyApplied = false;
          void save({ party: saved.name, members: saved.members });
        }
      }
      void syncPartyMembers();
      void dressTokens();
      render();
    }
  });
  var renderQueued = false;
  function draw() {
    const active = document.activeElement;
    const keep = active?.id === "add-search" ? active.value : null;
    if (keep === null && active && root.contains(active) && active.tagName === "INPUT" && active.type !== "checkbox") {
      renderQueued = true;
      return;
    }
    renderQueued = false;
    captureForm();
    root.innerHTML = ui.role === "GM" ? gmHtml() : playerHtml();
    if (ui.role === "GM") wireGm();
    if (keep !== null) {
      const box = document.getElementById("add-search");
      if (box) {
        box.value = keep;
        box.focus();
      }
    }
  }
  function captureForm() {
    const form = document.getElementById("party-form");
    if (!form) return;
    ui.formDraft = {
      name: document.getElementById("party-name").value,
      checked: [...form.querySelectorAll(".member input:checked")].map((i) => i.value),
      extra: document.getElementById("party-extra").value
    };
  }
  document.addEventListener("focusout", () => setTimeout(() => renderQueued && draw(), 0));
  setRenderer(draw);
  render();
  addResizeHandle();
  lib_default.onReady(async () => {
    void followTheme();
    ui.role = await lib_default.player.getRole();
    void applyPanelWidth();
    void lib_default.action.setHeight(ui.role === "GM" ? 560 : 320).catch(() => void 0);
    const applyRoom = (metadata) => {
      const next = readTheatre(metadata[THEATRE_KEY]);
      ui.theatreOrder = metadata[THEATRE_ORDER_KEY] ?? null;
      if (ui.role === "GM" && next.rev >= ui.theatre.rev) {
        ui.theatre = next;
        ui.state = next.active ? next.combat : ui.sceneState;
      }
      render();
    };
    const load = async () => {
      const metadata = await lib_default.scene.getMetadata();
      ui.sceneState = readCombat(metadata);
      ui.sceneLoaded = true;
      ui.state = ui.theatre.active ? ui.theatre.combat : ui.sceneState;
      ui.order = readOrder(metadata);
      if (ui.role === "GM") {
        ui.items = await lib_default.scene.items.getItems();
        void dressTokens();
      }
      render();
    };
    lib_default.scene.onMetadataChange((metadata) => {
      ui.sceneState = readCombat(metadata);
      if (!ui.theatre.active) ui.state = ui.sceneState;
      ui.order = readOrder(metadata);
      render();
    });
    lib_default.room.onMetadataChange(applyRoom);
    applyRoom(await lib_default.room.getMetadata());
    lib_default.scene.onReadyChange((ready) => {
      if (ready) void load();
      else ui.sceneLoaded = false;
    });
    if (ui.role === "GM") {
      lib_default.scene.items.onChange((next) => {
        ui.items = next;
        void dressTokens();
        render();
      });
      channel.post({ type: "get-status" });
      channel.post({ type: "get-parties" });
      channel.post({ type: "get-encounters" });
    }
    lib_default.player.onChange((p) => {
      if (p.role !== ui.role) {
        ui.role = p.role;
        void load();
      }
    });
    if (await lib_default.scene.isReady()) await load();
    await migrateGroupKeys();
    await syncPartyMembers();
  });
})();
