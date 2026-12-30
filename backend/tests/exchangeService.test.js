const { test } = require('node:test');
const assert = require('node:assert/strict');
const exchangeRepository = require('../src/repositories/exchangeRepository');
const exchangeService = require('../src/services/exchangeService');

// DB에 연결하지 않도록 저장 함수만 가짜로 바꿔서 검증 규칙을 확인한다.
test('createItem accepts only valid prices and stock, and ignores unknown fields', async (t) => {
    t.mock.method(exchangeRepository, 'createItem', async (data) => data);
    const base = { name: ' 쿠폰 ', price: 100, stock: 1 };

    assert.deepEqual(
        await exchangeService.createItem({ ...base, id: 99, userId: 'other' }, 'admin'),
        { name: '쿠폰', price: 100, stock: 1, userId: 'admin' },
    );
    for (const invalid of [{ price: -1000 }, { price: 0 }, { price: 4 }, { price: '100' }, { stock: -1 }, { stock: 1.5 }, { name: '  ' }]) {
        await assert.rejects(exchangeService.createItem({ ...base, ...invalid }, 'admin'), { status: 400 });
    }
});

test('updateItem keeps an old price that is not a multiple of 10 but rejects a new one', async (t) => {
    t.mock.method(exchangeRepository, 'findItemById', async (id) => (id === '1' ? { price: 15 } : null));
    t.mock.method(exchangeRepository, 'updateItem', async (item, data) => data);

    assert.deepEqual(await exchangeService.updateItem('1', { price: 15, stock: 3 }), { price: 15, stock: 3 });
    await assert.rejects(exchangeService.updateItem('1', { price: 25 }), { status: 400 });
    await assert.rejects(exchangeService.updateItem('2', { stock: 3 }), { status: 404 });
});

test('exchangeItem rejects a missing or invalid item id before touching the database', async () => {
    for (const body of [undefined, {}, { itemId: 'abc' }, { itemId: 0 }]) {
        await assert.rejects(exchangeService.exchangeItem('user', body), { status: 400 });
    }
});
