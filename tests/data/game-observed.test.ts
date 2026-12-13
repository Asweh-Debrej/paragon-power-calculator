import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FAMILY_IDS, DIFFICULTIES } from '../../src/data';
import { evaluateRange } from '../../src/domain/power';
import { analyzeSetup, emptySetup } from '../../src/domain/setup';
import { game, profile } from '../helpers';

const Fixture = z.object({
  id: z.string(),
  probe: z.string(),
  gameVersion: z.string(),
  platform: z.string(),
  observedAt: z.string(),
  family: z.enum(FAMILY_IDS),
  difficulty: z.enum(DIFFICULTIES),
  towers: z.array(
    z.object({
      path: z.tuple([z.number(), z.number(), z.number()]),
      count: z.number().int().min(1),
      paid: z.number().int().nullable(),
    }),
  ),
  pops: z.number().int().min(0),
  income: z.number().int().min(0),
  slider: z.number().int().min(0),
  totems: z.number().int().min(0),
  extraT5Allowance: z.number().int().min(0),
  observedDegree: z.number().int().min(1).max(100),
  source: z.enum(['final-degree', 'degrees-of-insight']),
  evidence: z.string(),
  notes: z.string().optional(),
});

const dir = 'tests/fixtures/game-observed';
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('game-observed fixtures', () => {
  it('are all well formed', () => {
    for (const f of files) Fixture.parse(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  });
  it.skipIf(files.length === 0).each(files)('%s matches the calculator range', (f) => {
    const x = Fixture.parse(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
    const setup = {
      ...emptySetup(),
      towers: x.towers.map((t, i) => ({ id: `f${i}`, ...t })),
      pops: x.pops,
      income: x.income,
      slider: x.slider,
    };
    const a = analyzeSetup(
      profile,
      x.family,
      setup,
      game({ difficulty: x.difficulty, placedTotems: x.totems, extraT5Allowance: x.extraT5Allowance }),
    );
    expect(a.missing).toEqual([]);
    const r = evaluateRange(profile, a.powerInput);
    expect(x.observedDegree).toBeGreaterThanOrEqual(r.low.degree);
    expect(x.observedDegree).toBeLessThanOrEqual(r.high.degree);
  });
});
