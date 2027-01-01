const express = require('express');

const router = express.Router();
const commentController = require('../controllers/commentController');

const authMiddleware = require('../middlewares/authMiddleware');
const validateIdParam = require('../middlewares/validateIdParam');

router.param('id', validateIdParam); // 주소의 번호가 숫자가 아니면 400

router.post('/posts/:id/comments', authMiddleware, commentController.createComment);
router.delete('/comments/:id', authMiddleware, commentController.deleteComment);
router.patch('/comments/:id/accept', authMiddleware, commentController.acceptComment);

module.exports = router;