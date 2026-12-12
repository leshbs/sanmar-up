import Matter from 'matter-js';
import { SHAPE_CELLS, getShapeBounds, type BlockType, type ContactEdge, type PhysicsBlock, type PhysicsModifierPort, type PhysicsPort, type PhysicsResult } from '@sanmar/shared';
import type { GameRules } from './rules/GameRules.js';

const { Bodies, Body, Collision, Composite, Engine } = Matter;
type Entry = { id: string; type: BlockType; body: Matter.Body; phase: 'aiming' | 'falling' | 'settled'; offset: Matter.Vector; stableMs: number };
const ok = (): PhysicsResult => ({ ok: true });
const fail = (reason: 'INVALID_STATE' | 'OUT_OF_BOUNDS' | 'OVERLAP' | 'NOT_FOUND'): PhysicsResult => ({ ok: false, reason });
const BASE_MS = 1000 / 60;

/** Standalone Matter engine: D2 alone advances it via step(). */
export class MatterPhysicsPort implements PhysicsPort, PhysicsModifierPort {
  private readonly engine = Engine.create({ enableSleeping: false, positionIterations: 10, velocityIterations: 10 });
  private readonly foundation: Matter.Body;
  private readonly entries = new Map<string, Entry>();
  private gravityMultiplier = 1;
  constructor(private readonly rules: GameRules) {
    const c = rules.config;
    this.engine.gravity.y = 1;
    this.engine.gravity.scale = 0.0018;
    this.foundation = Bodies.rectangle((c.boardLeftWorldPx + c.boardRightWorldPx) / 2, c.foundationTopY + 50, c.boardRightWorldPx - c.boardLeftWorldPx, 100, { isStatic: true, label: 'foundation', friction: 0.8 });
    Composite.add(this.engine.world, this.foundation);
  }
  private anchor(entry: Entry): Matter.Vector {
    const { body, offset } = entry;
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    return { x: body.position.x - (offset.x * c - offset.y * s), y: body.position.y - (offset.x * s + offset.y * c) };
  }
  private setAnchor(entry: Entry, x: number, y: number, angle: number): void {
    Body.setAngle(entry.body, angle);
    const c = Math.cos(angle), s = Math.sin(angle);
    Body.setPosition(entry.body, { x: x + entry.offset.x * c - entry.offset.y * s, y: y + entry.offset.x * s + entry.offset.y * c });
  }
  private validate(entry: Entry): PhysicsResult {
    const b = entry.body.bounds, c = this.rules.config;
    if (b.min.x < c.boardLeftWorldPx - 1e-7 || b.max.x > c.boardRightWorldPx + 1e-7 || b.max.y > c.foundationTopY + 1e-7) return fail('OUT_OF_BOUNDS');
    const parts = entry.body.parts.slice(1);
    for (const other of this.entries.values()) {
      if (other === entry) continue;
      for (const a of parts) for (const b of other.body.parts.slice(1)) {
        const collision = Collision.collides(a, b);
        if (collision && collision.depth > 1e-7) return fail('OVERLAP');
      }
    }
    return ok();
  }
  createAimingBlock(id: string, type: BlockType, x: number, y: number): PhysicsResult {
    if (id === 'foundation' || this.entries.has(id) || [...this.entries.values()].some(e => e.phase === 'aiming')) return fail('INVALID_STATE');
    if (!Number.isFinite(x) || !Number.isFinite(y)) return fail('OUT_OF_BOUNDS');
    const cell = this.rules.config.cellSizeWorldPx, bounds = getShapeBounds(type);
    const parts = SHAPE_CELLS[type].map(([col, row]) => Bodies.rectangle(x + (col + 0.5 - bounds.centerCol) * cell, y + (row + 0.5 - bounds.centerRow) * cell, cell, cell));
    const body = Body.create({ parts, friction: 0.8, frictionStatic: 1, restitution: 0, frictionAir: 0.03, slop: 0.05 });
    // A little rotational inertia makes narrow towers forgiving without
    // freezing their movement when the tower is pushed or poorly supported.
    Body.setInertia(body, body.inertia * 4);
    const entry: Entry = { id, type, body, phase: 'aiming', offset: { x: body.position.x - x, y: body.position.y - y }, stableMs: 0 };
    const result = this.validate(entry);
    if (result.ok) this.entries.set(id, entry);
    return result;
  }
  moveAimingBlock(id: string, x: number): PhysicsResult {
    const entry = this.entries.get(id);
    if (!entry) return fail('NOT_FOUND');
    if (entry.phase !== 'aiming') return fail('INVALID_STATE');
    if (!Number.isFinite(x)) return fail('OUT_OF_BOUNDS');
    const old = this.anchor(entry);
    this.setAnchor(entry, x, old.y, entry.body.angle);
    const result = this.validate(entry);
    if (!result.ok) this.setAnchor(entry, old.x, old.y, entry.body.angle);
    return result;
  }
  rotateClockwise90(id: string): PhysicsResult {
    const entry = this.entries.get(id);
    if (!entry) return fail('NOT_FOUND');
    if (entry.phase !== 'aiming') return fail('INVALID_STATE');
    const anchor = this.anchor(entry), angle = entry.body.angle;
    this.setAnchor(entry, anchor.x, anchor.y, angle + Math.PI / 2);
    const result = this.validate(entry);
    if (!result.ok) this.setAnchor(entry, anchor.x, anchor.y, angle);
    return result;
  }
  drop(id: string): PhysicsResult {
    const entry = this.entries.get(id);
    if (!entry) return fail('NOT_FOUND');
    if (entry.phase !== 'aiming') return fail('INVALID_STATE');
    entry.phase = 'falling';
    Composite.add(this.engine.world, entry.body);
    return ok();
  }
  step(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0) return;
    Engine.update(this.engine, ms);
    const contacts = this.getContactEdges();
    for (const entry of this.entries.values()) {
      if (entry.phase === 'aiming') continue;
      const b = entry.body, c = this.rules.config;
      const touching = contacts.some(e => e.a === entry.id || e.b === entry.id);
      // Damp contact wobble without locking rotation or preventing a real fall.
      if (touching) Body.setAngularVelocity(b, b.angularVelocity * Math.pow(0.45, ms / BASE_MS));
      const moving = Body.getSpeed(b) * 1000 / BASE_MS > c.settleLinearSpeedThreshold || Math.abs(Body.getAngularSpeed(b)) * 180 / Math.PI * 1000 / BASE_MS > c.settleAngularSpeedThreshold;
      entry.stableMs = !moving && touching ? entry.stableMs + ms : 0;
      entry.phase = entry.stableMs >= c.settleDurationMs ? 'settled' : 'falling';
    }
  }
  getBlocks(): readonly PhysicsBlock[] {
    return [...this.entries.values()].map(e => {
      const anchor = this.anchor(e), body = e.body;
      return { id: e.id, type: e.type, phase: e.phase, xWorldPx: anchor.x, yWorldPx: anchor.y, rotationDeg: ((body.angle * 180 / Math.PI) % 360 + 360) % 360, topYWorldPx: Math.min(...body.parts.slice(1).flatMap(p => p.vertices.map(v => v.y))), linearSpeedWorldPxPerSec: Body.getSpeed(body) * 1000 / BASE_MS, angularSpeedDegPerSec: Math.abs(Body.getAngularSpeed(body)) * 180 / Math.PI * 1000 / BASE_MS };
    });
  }
  getContactEdges(): readonly ContactEdge[] {
    const ids = new Map<Matter.Body, string>([[this.foundation, 'foundation']]);
    for (const e of this.entries.values()) if (e.phase !== 'aiming') ids.set(e.body, e.id);
    const edges = new Map<string, ContactEdge>();
    for (const pair of this.engine.pairs.list) {
      if (!pair.isActive) continue;
      const a = ids.get(pair.bodyA.parent), b = ids.get(pair.bodyB.parent);
      if (!a || !b || a === b) continue;
      const [first, second] = a < b ? [a, b] : [b, a];
      edges.set(JSON.stringify([first, second]), { a: first, b: second });
    }
    return [...edges.values()];
  }
  removeBlocks(ids: readonly string[]): void {
    for (const id of ids) { const e = this.entries.get(id); if (e) { Composite.remove(this.engine.world, e.body); this.entries.delete(id); } }
  }
  reset(): void { this.removeBlocks([...this.entries.keys()]); Engine.clear(this.engine); this.setGravityMultiplier(1); }
  setGravityMultiplier(multiplier: number): void { if (Number.isFinite(multiplier) && multiplier > 0) { this.gravityMultiplier = multiplier; this.engine.gravity.scale = 0.0018 * this.gravityMultiplier; } }
  applyImpulseToBlocks(ids: readonly string[], impulse: { xWorldPxPerSec: number; yWorldPxPerSec: number; angularDegPerSec?: number }): PhysicsResult {
    if (![impulse.xWorldPxPerSec, impulse.yWorldPxPerSec, impulse.angularDegPerSec ?? 0].every(Number.isFinite)) return fail('INVALID_STATE');
    let found = false;
    for (const id of ids) { const e = this.entries.get(id); if (!e || e.phase === 'aiming') continue; found = true; Body.setVelocity(e.body, { x: e.body.velocity.x + impulse.xWorldPxPerSec * BASE_MS / 1000, y: e.body.velocity.y + impulse.yWorldPxPerSec * BASE_MS / 1000 }); Body.setAngularVelocity(e.body, e.body.angularVelocity + (impulse.angularDegPerSec ?? 0) * Math.PI / 180 * BASE_MS / 1000); e.phase = 'falling'; e.stableMs = 0; }
    return found ? ok() : fail('NOT_FOUND');
  }
}

