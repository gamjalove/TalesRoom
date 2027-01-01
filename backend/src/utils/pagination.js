// 목록 조회의 page, size를 안전한 범위로 바꾼다 (값이 잘못되면 기본값, 너무 크면 최댓값)
const MAX_PAGE = 1000000;   // 너무 큰 page가 SQL의 OFFSET 범위를 넘지 않게
const MAX_SIZE = 50;        // 한 번에 조회할 수 있는 최대 개수

function parsePagination(query) {
    const page = Math.min(Math.max(parseInt(query.page, 10) || 1, 1), MAX_PAGE);
    const size = Math.min(Math.max(parseInt(query.size, 10) || 10, 1), MAX_SIZE);
    return { page, size, offset: (page - 1) * size };
}

module.exports = { MAX_PAGE, parsePagination };
