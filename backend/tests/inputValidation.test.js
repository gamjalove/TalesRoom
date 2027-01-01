const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const errorHandler = require('../src/middlewares/errorHandler');
const validateIdParam = require('../src/middlewares/validateIdParam');
const { parsePagination } = require('../src/utils/pagination');
const { isValidEmail, isValidUserId, isValidNickname, requireText } = require('../src/utils/validators');

test('signup rules match the signup screen', () => {
    assert.equal(isValidUserId('user01'), true);
    for (const id of ['abc', 'a'.repeat(21), 'User01', '관리자01', 'user 01', 12345, undefined]) assert.equal(isValidUserId(id), false);

    assert.equal(isValidNickname('민하'), true);
    for (const nickname of ['가', '가'.repeat(11), 12, undefined]) assert.equal(isValidNickname(nickname), false);

    assert.equal(isValidEmail('kim@test.com'), true);
    assert.equal(isValidEmail(`${'a'.repeat(100)}@test.com`), false);
});

test('requireText rejects non-strings, blank text, and text over the limit', () => {
    assert.doesNotThrow(() => requireText('가'.repeat(10), '내용을', 10));
    for (const value of [undefined, 5, ['x'], { a: 1 }, '', ' \n ', '가'.repeat(11)]) {
        assert.throws(() => requireText(value, '내용을', 10), { status: 400 });
    }
});

test('parsePagination falls back to defaults and caps large values', () => {
    assert.deepEqual(parsePagination({}), { page: 1, size: 10, offset: 0 });
    assert.deepEqual(parsePagination({ page: '3', size: '5' }), { page: 3, size: 5, offset: 10 });
    assert.deepEqual(parsePagination({ page: 'abc', size: '-1' }), { page: 1, size: 1, offset: 0 });

    const capped = parsePagination({ page: '99999999999999999999', size: '1000000' });
    assert.equal(capped.size, 50);
    assert.ok(Number.isSafeInteger(capped.offset));
});

test('validateIdParam only lets through a whole number that fits the id column', async (t) => {
    const app = express();
    const router = express.Router();
    router.param('id', validateIdParam);
    router.get('/:id', (req, res) => res.json({ id: req.params.id }));
    app.use(router);
    app.use(errorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const base = `http://127.0.0.1:${server.address().port}`;

    for (const id of ['1', '2147483647']) assert.equal((await fetch(`${base}/${id}`)).status, 200);
    for (const id of ['abc', '12abc', '0', '-1', '1.5', '2147483648']) assert.equal((await fetch(`${base}/${id}`)).status, 400);
});

// 라우터 파일에서 미들웨어를 불러오기 전에 사용하면 서버가 켜지지 않는다
test('every router that checks ids can be loaded', () => {
    for (const name of ['postRouter', 'commentRouter', 'bookmarkRouter', 'exchangeRouter']) {
        assert.doesNotThrow(() => require(`../src/routes/${name}`));
    }
});
