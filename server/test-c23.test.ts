import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { store, mockDb } = vi.hoisted(() => {
  type DocData = Record<string, any>;
  const store: Record<string, Record<string, DocData>> = {};
  let autoId = 0;

  const col = (name: string) => {
    if (!store[name]) store[name] = {};
    return store[name];
  };

  const toFirestoreOutput = (val: any): any => {
    if (val instanceof Date) {
      return {
        toDate: () => val,
        toMillis: () => val.getTime(),
        seconds: Math.floor(val.getTime() / 1000),
      };
    }
    if (Array.isArray(val)) return val.map(toFirestoreOutput);
    if (val && typeof val === 'object') {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = toFirestoreOutput(v);
      }
      return out;
    }
    return val;
  };

  function makeDocRef(collectionName: string, id: string) {
    return {
      id,
      __collection: collectionName,
      get: async () => {
        const data = col(collectionName)[id];
        return {
          id,
          exists: data !== undefined,
          data: () => (data ? toFirestoreOutput(data) : undefined),
          ref: makeDocRef(collectionName, id),
        };
      },
      set: async (data: DocData) => {
        col(collectionName)[id] = { ...data };
      },
      update: async (data: DocData) => {
        if (col(collectionName)[id]) {
          col(collectionName)[id] = { ...col(collectionName)[id], ...data };
        }
      },
      delete: async () => {
        delete col(collectionName)[id];
      },
    };
  }

  const makeQuery = (
    collectionName: string,
    filters: Array<{ field: string; op: string; value: any }> = []
  ) => {
    const query: any = {
      where: (field: string, op: string, value: any) =>
        makeQuery(collectionName, [...filters, { field, op, value }]),
      select: () => query,
      orderBy: () => query,
      limit: () => query,
      get: async () => {
        const entries = Object.entries(col(collectionName)).filter(([, doc]) =>
          filters.every(({ field, op, value }) => {
            if (op === '==') return doc[field] === value;
            if (op === 'in' && Array.isArray(value)) return value.includes(doc[field]);
            return true;
          })
        );
        return {
          empty: entries.length === 0,
          size: entries.length,
          docs: entries.map(([id, data]) => ({
            id,
            exists: true,
            data: () => toFirestoreOutput(data),
            ref: makeDocRef(collectionName, id),
          })),
        };
      },
    };
    return query;
  };

  let txQueue = Promise.resolve();

  const mockDb = {
    collection: (name: string) => ({
      ...makeQuery(name),
      doc: (id?: string) => makeDocRef(name, id || `auto_${++autoId}`),
      add: async (data: DocData) => {
        const id = `auto_${++autoId}`;
        col(name)[id] = { ...data };
        return makeDocRef(name, id);
      },
    }),
    batch: () => {
      const ops: Array<() => Promise<void>> = [];
      return {
        delete: (ref: any) => {
          ops.push(() => ref.delete());
        },
        update: (ref: any, data: DocData) => {
          ops.push(() => ref.update(data));
        },
        set: (ref: any, data: DocData) => {
          ops.push(() => ref.set(data));
        },
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
    runTransaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const run = async () => {
        const tx = {
          get: (ref: any) => ref.get(),
          set: (ref: any, data: DocData) => ref.set(data),
          update: (ref: any, data: DocData) => ref.update(data),
        };
        return fn(tx);
      };
      const result = txQueue.then(run, run);
      txQueue = result.then(
        () => undefined,
        () => undefined
      );
      return result;
    },
  };

  return { store, mockDb };
});

vi.mock('./src/config/firebaseAdmin', () => ({
  db: mockDb,
}));

import { db } from './src/config/firebaseAdmin';
import { codingDashboardService } from './src/services/coding/codingDashboardService';
import { codingAnalyticsService } from './src/services/coding/codingAnalyticsService';

describe('C23 Smart Daily Assignment Tests', () => {
  const userId = 'test-user-c23';
  const timezone = 'UTC';

  beforeEach(async () => {
    Object.keys(store).forEach((k) => delete store[k]);

    // Setup active problems
    await db.collection('codingProblems').doc('c23-easy-1').set({
      id: 'c23-easy-1',
      difficulty: 'EASY',
      topics: ['Arrays', 'Strings'],
      isActive: true
    });
    await db.collection('codingProblems').doc('c23-easy-2').set({
      id: 'c23-easy-2',
      difficulty: 'EASY',
      topics: ['Math'],
      isActive: true
    });
    await db.collection('codingProblems').doc('c23-med-1').set({
      id: 'c23-med-1',
      difficulty: 'MEDIUM',
      topics: ['Dynamic Programming'],
      isActive: true
    });
    await db.collection('codingProblems').doc('c23-hard-1').set({
      id: 'c23-hard-1',
      difficulty: 'HARD',
      topics: ['Graphs'],
      isActive: true
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
  });

  it('Test 1 - User with no history receives an appropriate fallback assignment (EASY)', async () => {
    const data = await codingDashboardService.getDashboardData(userId, timezone);
    expect(data.dailyAssignment).toBeDefined();
    expect(data.dailyAssignment?.difficulty).toBe('EASY');
    expect(data.dailyAssignment?.reason).toContain('beginner-friendly');
  });

  it('Test 2, 3 - Successfully solved problems are excluded, failed attempts do not count', async () => {
    // Attempted but failed an easy problem
    await db.collection('codingSubmissions').add({
      userId,
      problemId: 'c23-easy-1',
      status: 'WRONG_ANSWER',
      language: 'python',
      submittedAt: new Date()
    });

    // Actually solved another problem
    await db.collection('codingSubmissions').add({
      userId,
      problemId: 'c23-med-1',
      status: 'ACCEPTED',
      language: 'python',
      submittedAt: new Date()
    });

    const data = await codingDashboardService.getDashboardData(userId, timezone);
    
    // It should NOT assign c23-med-1 because it is solved
    expect(data.dailyAssignment?.problemId).not.toBe('c23-med-1');
  });

  it('Test 4 - Difficulty selection responds appropriately to user history', async () => {
    // Simulate user who solved 5 easy problems
    for (let i = 0; i < 5; i++) {
      // Mock 5 easy problem completions
      await db.collection('codingSubmissions').add({
        userId,
        problemId: `dummy-easy-${i}`,
        status: 'ACCEPTED',
        language: 'python',
        submittedAt: new Date()
      });
      // We also need to add these problems to the DB so analytics counts them properly
      await db.collection('codingProblems').doc(`dummy-easy-${i}`).set({
        id: `dummy-easy-${i}`,
        difficulty: 'EASY',
        topics: ['Math']
      });
    }

    const data = await codingDashboardService.getDashboardData(userId, timezone);
    // User solved >= 5 EASY, so target difficulty should jump to MEDIUM
    expect(data.dailyAssignment?.difficulty).toBe('MEDIUM');
    // c23-med-1 is the only medium active
    expect(data.dailyAssignment?.problemId).toBe('c23-med-1');
  });

  it('Test 5 - Topic coverage avoids unnecessary repetition when alternatives exist', async () => {
    // User must not be a "new user" (needs >= 1 solved) to enter topic rotation logic
    await db.collection('codingSubmissions').add({
      userId,
      problemId: 'dummy-starter',
      status: 'ACCEPTED',
      language: 'python',
      submittedAt: new Date()
    });

    // User already assigned c23-easy-1 ('Arrays', 'Strings')
    await db.collection('codingDailyAssignments').add({
      userId,
      problemId: 'c23-easy-1',
      dateKey: '2020-01-01',
      topic: 'Arrays',
      assignedAt: new Date()
    });

    // The logic should prefer c23-easy-2 ('Math') because it hasn't been practiced
    const data = await codingDashboardService.getDashboardData(userId, timezone);
    expect(data.dailyAssignment?.problemId).toBe('c23-easy-2');
  });

  it('Test 10 - Missing or incomplete problem metadata does not crash selection', async () => {
    await db.collection('codingProblems').doc('c23-missing-meta').set({
      id: 'c23-missing-meta',
      difficulty: 'EASY', // missing topics
      isActive: true
    });

    // Set all other c23 problems to inactive to force the selection of the missing metadata one
    const existing = await db.collection('codingProblems').get();
    const batch = db.batch();
    existing.docs.forEach(doc => {
      if (doc.id.startsWith('c23-') && doc.id !== 'c23-missing-meta') {
        batch.update(doc.ref, { isActive: false });
      }
    });
    await batch.commit();

    const data = await codingDashboardService.getDashboardData(userId, timezone);
    expect(data.dailyAssignment?.problemId).toBe('c23-missing-meta');
    expect(data.dailyAssignment?.topic).toBe('General'); // Fallback topic
  });

  it('Test 6 - Assignment identity remains stable for repeated requests on the same day', async () => {
    const data1 = await codingDashboardService.getDashboardData(userId, timezone);
    const data2 = await codingDashboardService.getDashboardData(userId, timezone);

    expect(data1.dailyAssignment?.problemId).toBe(data2.dailyAssignment?.problemId);
    expect(data1.dailyAssignment?.id).toBe(data2.dailyAssignment?.id);
  });

  it('Test 7 - Different users receive independently computed assignments', async () => {
    const user2 = 'test-user-c23-alt';
    const data1 = await codingDashboardService.getDashboardData(userId, timezone);
    const data2 = await codingDashboardService.getDashboardData(user2, timezone);

    // Clean up user 2
    const existingAssignments = await db.collection('codingDailyAssignments').where('userId', '==', user2).get();
    const batch = db.batch();
    existingAssignments.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();

    // Can be same or different depending on deterministic hash, but logic is independent
    expect(data1.dailyAssignment?.userId).toBe(userId);
    expect(data2.dailyAssignment?.userId).toBe(user2);
  });

  it('Test 8 - Exhausted problem pool is handled safely', async () => {
    // Solved ALL available active problems
    await db.collection('codingSubmissions').add({ userId, problemId: 'c23-easy-1', status: 'ACCEPTED', submittedAt: new Date() });
    await db.collection('codingSubmissions').add({ userId, problemId: 'c23-easy-2', status: 'ACCEPTED', submittedAt: new Date() });
    await db.collection('codingSubmissions').add({ userId, problemId: 'c23-med-1', status: 'ACCEPTED', submittedAt: new Date() });
    await db.collection('codingSubmissions').add({ userId, problemId: 'c23-hard-1', status: 'ACCEPTED', submittedAt: new Date() });

    const data = await codingDashboardService.getDashboardData(userId, timezone);
    // Should fallback to any active problem safely rather than crashing
    expect(data.dailyAssignment).toBeDefined();
    expect(data.dailyAssignment?.problemId).toBeDefined();
  });
  
  it('Test 9 - Concurrent assignment requests do not create conflicting assignments', async () => {
    const req1 = codingDashboardService.getDashboardData(userId, timezone);
    const req2 = codingDashboardService.getDashboardData(userId, timezone);
    const req3 = codingDashboardService.getDashboardData(userId, timezone);

    const [res1, res2, res3] = await Promise.all([req1, req2, req3]);
    
    expect(res1.dailyAssignment?.id).toBe(res2.dailyAssignment?.id);
    expect(res2.dailyAssignment?.id).toBe(res3.dailyAssignment?.id);
  });

});
