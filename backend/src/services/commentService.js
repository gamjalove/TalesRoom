const commentRepository = require('../repositories/commentRepository');
const { sequelize } = require('../models');
const { ACTIVITY_SCORE, lockUser, changeScore } = require('./scoreService');

// 1. 댓글 작성 비즈니스 로직
const createComment = async (postId, content, loginUser) => {
    // 내용 검증 (1 ~ 1000자 / 빈 값 체크)
    if (!content || content.trim().length === 0 || content.length > 1000) {
        const error = new Error('내용을 입력해주세요.');
        error.status = 400;
        throw error;
    }

    // 게시글 존재 여부 확인 
    const post = await commentRepository.findPostById(postId);
    if (!post) {
        const error = new Error('게시글을 찾을 수 없습니다.');
        error.status = 404;
        throw error;
    }

    // 댓글 생성과 점수 적립을 한 트랜잭션으로 처리 (하나라도 실패하면 모두 취소)
    const { newComment, author } = await sequelize.transaction(async (t) => {
        const author = await lockUser(loginUser.id, t);
        const newComment = await commentRepository.createComment(content, postId, loginUser.id, t);
        await changeScore(author, ACTIVITY_SCORE.COMMENT, t);
        return { newComment, author };
    }).catch((err) => {
        // 댓글을 쓰는 사이에 게시글이 삭제된 경우
        if (err.name !== 'SequelizeForeignKeyConstraintError') throw err;
        const error = new Error('게시글을 찾을 수 없습니다.');
        error.status = 404;
        throw error;
    });

    // 질문 카테고리인 경우 메시지 분기 처리
    const successMessage = post.category === 'QUESTION'
        ? '답변이 등록되었습니다.'
        : '댓글이 등록되었습니다.';

    return {
        id: newComment.id,
        author: { id: author.id, nickname: author.nickname, grade: author.grade },
        message: successMessage
    };
};

// 2. 댓글 삭제 비즈니스 로직 (댓글 삭제 시 점수 -3점 차감 및 등급 갱신 반영)
const deleteComment = async (commentId, loginUser) => {
    // 댓글 존재 여부 확인  
    const comment = await commentRepository.findCommentById(commentId);
    if (!comment) {
        const error = new Error('댓글을 찾을 수 없습니다.');
        error.status = 404;
        throw error;
    }

    // 채택된 답변인지 확인
    if (comment.isAccepted) {
        const error = new Error('채택된 답변은 삭제할 수 없습니다.');
        error.status = 400;
        throw error;
    }

    // 권한 검사 (작성자 본인 또는 관리자)
    const isOwner = comment.userId === loginUser.id;
    const isAdmin = loginUser.role === 'ADMIN';

    if (!isOwner && !isAdmin) {
        const error = new Error('작성자 또는 관리자만 삭제할 수 있습니다.');
        error.status = 403;
        throw error;
    }

    // 댓글 삭제와 작성자(comment.userId)의 점수 회수를 한 트랜잭션으로 처리
    await sequelize.transaction(async (t) => {
        const author = await lockUser(comment.userId, t);
        const removedCount = await commentRepository.removeComment(comment.id, t);
        // 동시에 들어온 다른 요청이 먼저 삭제하거나 채택한 경우: 점수를 두 번 빼지 않도록 중단
        if (!removedCount) {
            const error = new Error('이미 삭제되었거나 채택된 댓글입니다.');
            error.status = 400;
            throw error;
        }
        await changeScore(author, -ACTIVITY_SCORE.COMMENT, t);
    });

    return true;
};

//3. 답변 채택 비즈니스 로직
const acceptComment = async (commentId, loginUser) => {

    // 댓글 존재 여부 확인
    const comment = await commentRepository.findCommentById(commentId);

    if (!comment){
        const error= new Error('댓글을 찾을 수 없습니다.');
        error.status = 404;
        throw error;
    }

    return sequelize.transaction(async (t) => {
        // 게시글 존재 여부 확인 (채택 요청이 겹쳐도 하나만 통과하도록 게시글을 잠근다)
        const post = await commentRepository.findPostByIdForUpdate(comment.postId, t);

        if (!post){
            const error = new Error('게시글을 찾을 수 없습니다.');
            error.status = 404;
            throw error;
        }

        // 질문 카테고리인지 확인
        if (post.category !== 'QUESTION'){
            const error = new Error('질문 카테고리 글만 채택할 수 있습니다.');
            error.status = 400;
            throw error;
        }

        // 질문 작성자인지 확인
        if (post.userId !== loginUser.id){
            const error = new Error('질문 작성자만 채택할 수 있습니다.');
            error.status = 403;
            throw error;
        }

        // 본인 댓글은 채택 불가
        if (comment.userId === loginUser.id) {
            const error = new Error('본인 댓글은 채택할 수 없습니다.');
            error.status = 400;
            throw error;
        }

        // 이미 채택된 답변이 있는지 확인. 있으면 400 반환
        const accepted = await commentRepository.findAcceptedComment(post.id, t);

        if (accepted) {
            const error = new Error('이미 채택된 답변이 있습니다.');
            error.status = 400;
            throw error;
        }

        // 답변 채택
        const acceptedCount = await commentRepository.acceptComment(comment.id, t);

        if (!acceptedCount) {
            const error = new Error('댓글을 찾을 수 없습니다.');
            error.status = 404;
            throw error;
        }

        return {
            postId: post.id,
            acceptedId: comment.id,
            isSolved: true // 추후 게시글 조회 api 수정시 수정 필요
        };
    });
};


module.exports = { createComment, deleteComment, acceptComment };
