const { test } = require('node:test');
const assert = require('node:assert/strict');
const { User } = require('../src/models');
const commentRepository = require('../src/repositories/commentRepository');
const commentService = require('../src/services/commentService');

// DB에 연결하지 않도록 조회·삭제 함수만 가짜로 바꿔서 삭제 권한 규칙을 확인한다.
test('deleteComment allows the author and an ADMIN, and rejects other members', async (t) => {
    t.mock.method(commentRepository, 'findCommentById', async () => ({ id: 1, userId: 'author', isAccepted: 0 }));
    const remove = t.mock.method(commentRepository, 'removeComment', async () => {});
    t.mock.method(User, 'findByPk', async () => null);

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
