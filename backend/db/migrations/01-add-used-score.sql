-- 기존 DB용: 누적 활동 점수와 교환에 쓴 점수를 분리한다. (새로 만드는 DB는 schema.sql에 이미 반영됨)
-- 지금까지는 교환할 때 score를 직접 깎았으므로, 교환 내역만큼 score에 되돌려 주고 used_score에 기록한다.
-- 사용 가능 점수(score - used_score)는 실행 전 score와 같다.
USE talesroom;

ALTER TABLE `users`
  ADD COLUMN `used_score` integer NOT NULL DEFAULT 0 AFTER `score`;

-- 교환 내역이 있는 회원만 보정 (1점 = 10P, 10P 단위가 아니면 올림)
-- used_score = 0 조건이 있어 다시 실행해도 점수가 두 번 더해지지 않는다.
UPDATE `users` AS u
JOIN (
  SELECT `user_id`, SUM(CEIL(`used_points` / 10)) AS total
  FROM `point_exchanges`
  GROUP BY `user_id`
) AS e ON e.`user_id` = u.`id` COLLATE utf8mb4_unicode_ci -- 테이블마다 정렬 방식(collation)이 달라도 비교되게
SET u.`score` = COALESCE(u.`score`, 0) + e.total,
    u.`used_score` = e.total
WHERE u.`used_score` = 0;

-- 누적 점수에 맞춰 등급 재계산 (userService.calculateGrade와 같은 기준)
UPDATE `users`
SET `grade` = CASE
  WHEN `score` >= 1000 THEN '방탈출 장인'
  WHEN `score` >= 500 THEN '방탈출 고인물'
  WHEN `score` >= 200 THEN '베테랑 이스케이퍼'
  WHEN `score` >= 100 THEN '코드 브레이커'
  WHEN `score` >= 50 THEN '일반 방탈출러'
  ELSE '방린이'
END
WHERE `used_score` > 0;
