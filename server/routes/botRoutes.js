const express = require('express');
const router = express.Router();
const botController = require('../controllers/botController');
const authMiddleware = require('../middlewares/authMiddleware');
const multer = require('multer');

// Offload zip files to disk immediately instead of holding in RAM
const upload = multer({
    dest: 'uploads/',
    limits: { fileSize: 20 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
        if (file.originalname.toLowerCase().endsWith('.zip')) {
            return cb(null, true);
        }
        cb(new Error('Only .zip files are allowed'));
    }
});

const uploadZip = (req, res, next) => {
    upload.single('sourceFile')(req, res, err => err ? res.status(400).json({ error: err.message }) : next());
};

// Mount routes mapped to controller actions
router.post('/deploy', authMiddleware, uploadZip, botController.deploy);
router.get('/', authMiddleware, botController.getBots);
router.get('/:id/logs', authMiddleware, botController.logs);
router.get('/:id/deployments', authMiddleware, botController.deployments);
router.post('/:id/:action', authMiddleware, botController.action);

module.exports = router;
