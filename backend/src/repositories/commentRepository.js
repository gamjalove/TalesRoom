const { Comment, Post } = require('../models');

// 게시글 조회
const findPostById = async (postId) => {
    return await Post.findByPk(postId);
};

// 게시글을 잠그고 조회 (FOR UPDATE: 같은 글의 채택 요청을 한 번에 하나씩 처리)
const findPostByIdForUpdate = async (postId, transaction) => {
    return await Post.findByPk(postId, { transaction, lock: transaction.LOCK.UPDATE });
};

// 댓글 생성
const createComment = async (content, postId, userId, transaction) => {
    return await Comment.create({
        content,
        postId: postId,
        userId: userId
    }, { transaction });
};

// ID로 댓글 조회
const findCommentById = async (commentId) => {
    return await Comment.findByPk(commentId);
};

// 댓글 삭제: 삭제된 개수를 돌려준다 (그사이 채택됐거나 이미 삭제된 댓글이면 0)
const removeComment = async (commentId, transaction) => {
    return await Comment.destroy({ where: { id: commentId, isAccepted: 0 }, transaction });
};

// 해당 게시글에 이미 채택된 답변이 있는지 확인
const findAcceptedComment = async (postId, transaction) => {
    return await Comment.findOne({
        where: {
            postId,
            isAccepted: 1
        },
        transaction
    });
};

// 답변 채택: 변경된 개수를 돌려준다 (그사이 삭제된 댓글이면 0)
const acceptComment = async (commentId, transaction) => {
    const [updatedCount] = await Comment.update({ isAccepted: 1 }, { where: { id: commentId }, transaction });
    return updatedCount;
};


module.exports = { findPostById, findPostByIdForUpdate, createComment, findCommentById, removeComment, findAcceptedComment , acceptComment };