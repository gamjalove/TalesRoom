const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sequelize } = require('../src/models');
const recruitmentRepository = require('../src/repositories/recruitmentRepository');
const recruitmentService = require('../src/services/recruitmentService');

const author = { id: 'author' };

// DB에 연결하지 않도록 트랜잭션과 조회·변경 함수를 가짜로 바꾼다
function mockDb(t, { capacity, approvedCount, status = 'OPEN', applicationStatus = 'PENDING' }) {
    const tx = { LOCK: { UPDATE: 'UPDATE' } };
    t.mock.method(sequelize, 'transaction', async (work) => work(tx));
    const lock = t.mock.method(recruitmentRepository, 'findByIdForUpdate', async () => ({ id: 1, userId: author.id, capacity, status }));
    t.mock.method(recruitmentRepository, 'findApplicationById', async () => ({ id: 5, recruitmentId: 1, status: applicationStatus }));
    t.mock.method(recruitmentRepository, 'countApproved', async () => approvedCount);
    const update = t.mock.method(recruitmentRepository, 'updateApplicationStatus', async () => {});
    return { tx, lock, update };
}

test('decideApplication approves the last seat inside the transaction that locked the recruitment', async (t) => {
    const { tx, lock, update } = mockDb(t, { capacity: 2, approvedCount: 0 });

    const result = await recruitmentService.decideApplication(1, 5, author, { status: 'APPROVED' });
    assert.deepEqual([result.currentCount, result.isFull], [2, true]);
    assert.equal(lock.mock.calls[0].arguments[1], tx);
    assert.equal(update.mock.calls[0].arguments[2], tx);
});

test('decideApplication rejects an approval over capacity but still allows a rejection', async (t) => {
    const { update } = mockDb(t, { capacity: 2, approvedCount: 1 });

    await assert.rejects(recruitmentService.decideApplication(1, 5, author, { status: 'APPROVED' }), { status: 400 });
    assert.equal(update.mock.callCount(), 0);

    const result = await recruitmentService.decideApplication(1, 5, author, { status: 'REJECTED' });
    assert.equal(result.currentCount, 2);
});

test('decideApplication does not change an application that was already decided', async (t) => {
    const { update } = mockDb(t, { capacity: 5, approvedCount: 1, applicationStatus: 'APPROVED' });

    await assert.rejects(recruitmentService.decideApplication(1, 5, author, { status: 'REJECTED' }), { status: 400 });
    assert.equal(update.mock.callCount(), 0);
});

test('cancelRecruitment does not cancel a party that was already confirmed', async (t) => {
    mockDb(t, { capacity: 2, approvedCount: 1, status: 'CLOSED' });
    const updateStatus = t.mock.method(recruitmentRepository, 'updateStatus', async () => {});

    await assert.rejects(recruitmentService.cancelRecruitment(1, author), { status: 400 });
    assert.equal(updateStatus.mock.callCount(), 0);
});
