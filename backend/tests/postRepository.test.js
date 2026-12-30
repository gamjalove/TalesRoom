const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Post } = require('../src/models');
const postRepository = require('../src/repositories/postRepository');

// DB에 연결하지 않고, 상세 조회가 요청하는 작성자 컬럼만 확인한다.
test('post detail requests only public fields of post and comment authors', async (t) => {
    const findByPk = t.mock.method(Post, 'findByPk', async () => null);
    await postRepository.findByIdWithDetails(1);

    const [author, comments] = findByPk.mock.calls[0].arguments[1].include;
    assert.deepEqual(author.attributes, ['id', 'nickname', 'grade']);
    assert.deepEqual(comments.include[0].attributes, ['id', 'nickname', 'grade']);
});
