const themeReviewRepository = require('../repositories/themeReviewRepository');
const themeRepository = require('../repositories/themeRepository');
const { sequelize } = require('../models');
const { ACTIVITY_SCORE, lockUser, changeScore } = require('./scoreService');
const { requireText } = require('../utils/validators');

//1. 테마별 후기 목록 조회
const getThemeReviews = async (id, page, size) => {
  const limit = size;
  const offset = (page - 1) * limit;

  // 테마 존재하는지 확인
  const theme = await themeRepository.findThemeById(id);

  if (!theme) {
    const error = new Error('테마를 찾을 수 없습니다.');
    error.status = 404;
    throw error;
  }

  const result = await themeReviewRepository.findThemeReviews(id, limit, offset); //{count, rows} 반환

  // Sequelize 모델 결과(result) → API 응답 객체로 변환
  const items = result.rows.map((themeReview) => {
    const tr = themeReview.get({ plain: true });

    //JSON 응답 형식 맞춰서
    return {
      id: tr.id,
      rating: tr.rating,
      content: tr.content,
      author: {
        userId: tr.userId,
        nickname: tr.author.nickname
      },
      createdAt: tr.createdAt,
    };
  });

  return {
    items, //변환된 배열
    pagination: {
      page,
      size,
      totalCount: result.count, // 후기 총 개수
      totalPage: Math.ceil(result.count / size) //페이지네이션 적용시 총 페이지
    }
  }
}

//2. 후기 등록
const createThemeReview = async (rating, content, userId, themeId) => {

  // 로그인 여부 확인
  // JWT 미들웨어 완성 후에는 라우터에서 인증 처리
  if (!userId) {
    const error = new Error('로그인이 필요합니다.');
    error.status = 401;
    throw error;
  }

  // 입력값 검증
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    const error = new Error('평점은 1~5 사이여야 합니다.');
    error.status = 400;
    throw error;
  }
  requireText(content, '후기 내용을', 1000);

  //이 유저가 이미 후기를 작성했는지 조회
  const existingReview = await themeReviewRepository.findByThemeAndUser(themeId, userId);

  if (existingReview) {
    const error = new Error('이미 후기를 작성한 테마입니다.');
    error.status = 400;
    throw error;
  }

  // 테마 존재하는지 확인
  const theme = await themeRepository.findThemeById(themeId);

  if (!theme) {
    const error = new Error('테마를 찾을 수 없습니다.');
    error.status = 404;
    throw error;
  }

  // 후기 생성과 점수 적립을 한 트랜잭션으로 처리 (하나라도 실패하면 모두 취소)
  let review;
  try {
    review = await sequelize.transaction(async (t) => {
      const author = await lockUser(userId, t);
      const created = await themeReviewRepository.createThemeReview(rating, content, userId, themeId, t);
      await changeScore(author, ACTIVITY_SCORE.REVIEW, t);
      return created;
    });
  } catch (err) {
    // 동시에 두 번 등록한 경우: DB의 UNIQUE 제약이 두 번째 후기를 막는다
    if (err.name !== 'SequelizeUniqueConstraintError') throw err;
    const error = new Error('이미 후기를 작성한 테마입니다.');
    error.status = 400;
    throw error;
  }

  // 등록 후 평균 평점과 후기 개수 조회
  const summary = await themeReviewRepository.getRatingSummary(themeId);

  return {
    id: review.id, //새로 등록된 후기의 id 반환
    avgRating: summary.avgRating,
    reviewCount: summary.reviewCount
  }

}

// 3. 후기 삭제 (테마 후기 삭제 시 점수 -15점 차감 및 등급 갱신 반영)
const deleteThemeReview = async (themeId, loginUserId, role, targetUserId) => {
  if (!loginUserId) {
    const error = new Error('로그인이 필요합니다.');
    error.status = 401;
    throw error;
  }

  if (targetUserId && targetUserId !== loginUserId && role !== 'ADMIN') {
    const error = new Error('관리자만 다른 회원의 후기를 삭제할 수 있습니다.');
    error.status = 403;
    throw error;
  }

  const theme = await themeRepository.findThemeById(themeId);

  if (!theme) {
    const error = new Error('테마를 찾을 수 없습니다.');
    error.status = 404;
    throw error;
  }

  const userId = targetUserId || loginUserId;

  const existingReview = await themeReviewRepository.findByThemeAndUser(themeId, userId);

  if (!existingReview) {
    const error = new Error('작성한 후기가 없습니다.');
    error.status = 404;
    throw error;
  }

  // 후기 삭제와 작성자(userId)의 점수 회수를 한 트랜잭션으로 처리
  await sequelize.transaction(async (t) => {
    const author = await lockUser(userId, t);
    const removedCount = await themeReviewRepository.deleteThemeReview(userId, themeId, t);
    // 동시에 들어온 다른 요청이 먼저 삭제한 경우: 점수를 두 번 빼지 않도록 중단
    if (!removedCount) {
      const error = new Error('작성한 후기가 없습니다.');
      error.status = 404;
      throw error;
    }
    await changeScore(author, -ACTIVITY_SCORE.REVIEW, t);
  });

  const summary = await themeReviewRepository.getRatingSummary(themeId);

  return {
    avgRating: summary.avgRating,
    reviewCount: summary.reviewCount
  };
};

module.exports = { getThemeReviews, createThemeReview, deleteThemeReview };