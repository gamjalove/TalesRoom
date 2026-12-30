# 게시글 상세 응답의 이메일 노출 해결

> 팀 프로젝트 종료 후 개인적으로 진행한 개선 작업입니다. (기준: `v1.0-team` 태그)

**한 줄 요약:** 화면에 쓰지 않는 작성자 이메일과 권한 정보가 API 응답에 포함되던 문제를, 필요한 컬럼만 조회하도록 바꿔 해결했습니다.

## 문제

게시글 상세 API(`GET /api/posts/:id`) 응답에 글 작성자와 모든 댓글 작성자의 이메일, 권한이 들어 있었습니다. 화면에는 보이지 않지만, 로그인한 회원이면 누구나 브라우저 개발자 도구로 볼 수 있었습니다.

## 원인

작성자 정보를 조회할 때 `email`과 `role`까지 가져와 그대로 응답에 담았습니다.

## 해결

- 화면에 필요한 `id`, `nickname`, `grade`만 조회하게 했습니다.
- 글과 댓글 작성자가 같은 컬럼 목록을 쓰게 하고, 테스트로 고정했습니다.
- 다른 조회 코드도 점검해, 관리자용 회원 목록 외에는 다른 회원의 이메일을 가져오는 곳이 없음을 확인했습니다.

## 결과

| 구분 | 수정 전 | 수정 후 |
| --- | --- | --- |
| 작성자 정보 | id, nickname, email, role, grade | id, nickname, grade |

## 관련 코드

- [postRepository.js](../../backend/src/repositories/postRepository.js)
- [postRepository.test.js](../../backend/tests/postRepository.test.js)
