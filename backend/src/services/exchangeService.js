const { sequelize } = require('../models');
const exchangeRepository = require('../repositories/exchangeRepository');
const { lockUser } = require('./scoreService');

const CONVERSION_RATE = 10; // 1점 = 10P 환산 기준
const MAX_INT = 2147483647; // MySQL INT 최댓값

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// 상품 등록·수정 값 검사: 전달된 필드만 검사하고, 저장할 수 있는 필드만 골라서 돌려준다
// currentPrice: 수정 시 기존 가격 (10P 단위 규칙 이전에 등록된 상품도 재고 등은 수정할 수 있게)
function validateItemData(itemData, currentPrice) {
  const { name, description, price, stock } = itemData;
  const result = {};

  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
      throw httpError(400, "상품명은 1~100자로 입력해 주세요.");
    }
    result.name = name.trim();
  }
  if (description !== undefined) {
    if (description !== null && typeof description !== 'string') {
      throw httpError(400, "상품 설명 형식이 올바르지 않습니다.");
    }
    if (description && description.length > 1000) {
      throw httpError(400, "상품 설명은 1,000자 이하로 입력해 주세요.");
    }
    result.description = description;
  }
  if (price !== undefined) {
    // 점수는 정수라서 10P 단위가 아니면 정확히 차감할 수 없다
    const isValidUnit = price % CONVERSION_RATE === 0 || price === currentPrice;
    if (!Number.isSafeInteger(price) || price <= 0 || price > MAX_INT || !isValidUnit) {
      throw httpError(400, `가격은 ${CONVERSION_RATE}P 이상, ${CONVERSION_RATE}P 단위로 입력해 주세요.`);
    }
    result.price = price;
  }
  if (stock !== undefined) {
    if (!Number.isSafeInteger(stock) || stock < 0 || stock > MAX_INT) {
      throw httpError(400, "재고는 0 이상의 정수로 입력해 주세요.");
    }
    result.stock = stock;
  }
  return result;
}

// 1. 전체 상품 목록 조회
const getItems = async () => {
  return await exchangeRepository.findAllItems();
};

// 2. 상품 교환 처리 (1개 단가 기준 적용)
const exchangeItem = async (userId, body) => {
  const itemId = Number(body?.itemId);
  if (!Number.isSafeInteger(itemId) || itemId < 1) {
    throw httpError(400, "교환할 상품을 선택해 주세요.");
  }

  // 콜백 안에서 에러가 나면 자동 롤백, 정상 종료되면 자동 커밋
  return await sequelize.transaction(async (t) => {
    // 회원 → 상품 순서로 행을 잠근다 (FOR UPDATE)
    // - 동시에 들어온 교환은 앞 요청이 끝날 때까지 기다렸다가 최신 점수·재고로 검사한다
    // - 모든 조회에 transaction을 넘겨야 한다. 빠뜨리면 DB 연결을 하나 더 써서 요청이 몰릴 때 서버가 멈춘다
    const user = await lockUser(userId, t);

    const item = await exchangeRepository.findItemByIdForUpdate(itemId, t);
    if (!item || item.stock <= 0) {
      throw httpError(400, "존재하지 않거나 품절된 상품입니다.");
    }

    // 필요한 점수 (10P 단위가 아닌 기존 상품은 올림해서 차감)
    const requiredScore = Math.ceil(item.price / CONVERSION_RATE);
    const availableScore = (user.score || 0) - user.usedScore;
    if (availableScore < requiredScore) {
      throw httpError(400, "보유 포인트가 부족합니다.");
    }

    // 쓴 점수만 늘린다. 누적 활동 점수와 등급은 교환해도 그대로 유지된다
    await user.update({ usedScore: user.usedScore + requiredScore }, { transaction: t });

    // 교환 내역 생성 및 재고 차감
    return await exchangeRepository.createExchangeAndReduceStock(userId, item, t);
  });
};

// 3. 내 교환 내역 조회
const getMyExchanges = async (userId) => {
  return await exchangeRepository.findExchangesByUserId(userId);
};

// 4. [관리자] 전체 교환 내역 조회
const getAllExchanges = async () => {
  return await exchangeRepository.findAllExchanges();
};

// [관리자] 상품 등록 비즈니스 로직
const createItem = async (itemData, userId) => {
  const { name, price, stock } = itemData || {};
  if (!userId) {
    const err = new Error("관리자 정보가 없습니다.");
    err.status = 401;
    throw err;
  }
  if (!name || price === undefined || stock === undefined) {
    const err = new Error("상품명, 가격, 재고는 필수 입력 항목입니다.");
    err.status = 400;
    throw err;
  }
  return await exchangeRepository.createItem({ ...validateItemData(itemData), userId });
};

// [관리자] 상품 수정 비즈니스 로직
const updateItem = async (itemId, itemData) => {
  const item = await exchangeRepository.findItemById(itemId);
  if (!item) throw httpError(404, "해당 상품을 찾을 수 없습니다.");

  return await exchangeRepository.updateItem(item, validateItemData(itemData || {}, item.price));
};

// [관리자] 상품 삭제 비즈니스 로직
const deleteItem = async (itemId) => {
  const success = await exchangeRepository.deleteItem(itemId);
  if (!success) {
    const err = new Error("해당 상품을 찾을 수 없습니다.");
    err.status = 404;
    throw err;
  }
  return true;
};

module.exports = { getItems, exchangeItem, getMyExchanges, getAllExchanges, createItem, updateItem, deleteItem };