const { User } = require('../models');
const { calculateGrade } = require('./userService');

// 활동별 점수 (작성 시 적립, 삭제 시 회수)
const ACTIVITY_SCORE = { POST: 10, COMMENT: 3, REVIEW: 15 };

// 회원 행을 잠그고 조회한다 (FOR UPDATE)
// - 같은 회원의 점수를 바꾸는 요청은 앞 요청이 끝날 때까지 기다렸다가 최신 점수로 계산한다
// - 교착 상태를 막기 위해 글·댓글·상품보다 회원을 항상 먼저 잠근다
async function lockUser(userId, transaction) {
    const user = await User.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user) {
        const error = new Error('존재하지 않는 사용자입니다.');
        error.status = 404;
        throw error;
    }
    return user;
}

// 누적 활동 점수를 바꾸고 등급을 다시 계산한다 (lockUser로 잠근 회원만 전달)
// 교환에 쓴 점수(usedScore)는 건드리지 않으므로, 교환 후 글을 지우면 사용 가능 점수가 마이너스가 될 수 있다
async function changeScore(user, delta, transaction) {
    const score = Math.max((user.score || 0) + delta, 0);
    await user.update({ score, grade: calculateGrade(score) }, { transaction });
}

module.exports = { ACTIVITY_SCORE, lockUser, changeScore };
