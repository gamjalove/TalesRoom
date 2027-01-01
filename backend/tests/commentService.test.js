const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sequelize, User } = require('../src/models');
const commentRepository = require('../src/repositories/commentRepository');
const commentService = require('../src/services/commentService');

// DB에 연결하지 않도록 트랜잭션과 조회·삭제 함수를 가짜로 바꾼다. 돌려준 user에서 바뀐 점수를 확인할 수 있다.
function mockDb(t, { score, usedScore = 0, removedCount = 1 }) {
    const user = { id: 'author', score, usedScore, async update(values) { Object.assign(this, values); } };
    t.mock.method(sequelize, 'transaction', async (work) => work({ LOCK: { UPDATE: 'UPDATE' } }));
    t.mock.method(User, 'findByPk', async () => user);
    const remove = t.mock.method(commentRepository, 'removeComment', async () => removedCount);
    return { user, remove };
}

test('deleteComment allows the author and an ADMIN, and rejects other members', async (t) => {
    t.mock.method(commentRepository, 'findCommentById', async () => ({ id: 1, userId: 'author', isAccepted: 0 }));
    const { remove } = mockDb(t, { score: 10 });

    await assert.rejects(commentService.deleteComment(1, { id: 'other', role: null }), { status: 403 });
    assert.equal(remove.mock.callCount(), 0);

    assert.equal(await commentService.deleteComment(1, { id: 'author', role: null }), true);
    assert.equal(await commentService.deleteComment(1, { id: 'manager', role: 'ADMIN' }), true);
    assert.equal(remove.mock.callCount(), 2);
});

test('deleteComment protects an accepted answer even from an ADMIN', async (t) => {
    t.mock.method(commentRepository, 'findCommentById', async () => ({ id: 1, userId: 'author', isAccepted: 1 }));
    await assert.rejects(commentService.deleteComment(1, { id: 'manager', role: 'ADMIN' }), { status: 400 });
});

test('deleteComment takes back the score but keeps the score spent on exchanges', async (t) => {
    t.mock.method(commentRepository, 'findCommentById', async () => ({ id: 1, userId: 'author', isAccepted: 0 }));
    const { user } = mockDb(t, { score: 51, usedScore: 50 });

    await commentService.deleteComment(1, { id: 'author', role: null });
    assert.deepEqual([user.score, user.usedScore, user.grade], [48, 50, '방린이']);
});

test('deleteComment does not take the score twice when the comment is already gone', async (t) => {
    t.mock.method(commentRepository, 'findCommentById', async () => ({ id: 1, userId: 'author', isAccepted: 0 }));
    const { user } = mockDb(t, { score: 10, removedCount: 0 });

    await assert.rejects(commentService.deleteComment(1, { id: 'author', role: null }), { status: 400 });
    assert.equal(user.score, 10);
});

test('acceptComment allows only one accepted answer and checks it while the post is locked', async (t) => {
    const tx = { LOCK: { UPDATE: 'UPDATE' } };
    let accepted = null;
    t.mock.method(sequelize, 'transaction', async (work) => work(tx));
    t.mock.method(commentRepository, 'findCommentById', async (id) => ({ id, postId: 1, userId: 'answerer' }));
    const lock = t.mock.method(commentRepository, 'findPostByIdForUpdate', async () => ({ id: 1, userId: 'asker', category: 'QUESTION' }));
    t.mock.method(commentRepository, 'findAcceptedComment', async () => accepted);
    const accept = t.mock.method(commentRepository, 'acceptComment', async (id) => { accepted = { id }; return 1; });

    assert.equal((await commentService.acceptComment(7, { id: 'asker' })).acceptedId, 7);
    await assert.rejects(commentService.acceptComment(8, { id: 'asker' }), { status: 400 });
    assert.equal(accept.mock.callCount(), 1);
    assert.equal(lock.mock.calls[0].arguments[1], tx);
});
