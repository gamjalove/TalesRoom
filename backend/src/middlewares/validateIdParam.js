// 주소의 번호(:id) 검사. 라우터에서 router.param('id', validateIdParam)으로 등록한다.
// - /posts/abc 처럼 숫자가 아닌 번호가 DB까지 가면 서버 오류(500)가 난다
// - /comments/12abc 는 MySQL이 12로 바꿔 읽어 12번 댓글이 삭제될 수 있으므로, 숫자만 통과시킨다
const MAX_ID = 2147483647; // MySQL INT 최댓값

function validateIdParam(req, res, next, value) {
    if (/^[1-9]\d*$/.test(value) && Number(value) <= MAX_ID) return next();

    const error = new Error('잘못된 번호입니다.');
    error.status = 400;
    return next(error);
}

module.exports = validateIdParam;
