const fs = require('fs');
const multer = require('multer');
const path = require('path');
const { hasPathTraversal } = require('../utils/security');

function ensureDirectory(directoryPath) {
    if (!fs.existsSync(directoryPath)) {
        fs.mkdirSync(directoryPath, { recursive: true });
    }
}

function createUploadConfig(baseDir) {
    const uploadRoot = path.join(baseDir, 'uploads');
    const tempUploadsDir = path.join(baseDir, 'temp-uploads');

    ensureDirectory(uploadRoot);
    ensureDirectory(tempUploadsDir);

    const upload = multer({
        dest: tempUploadsDir,
        limits: {
            fileSize: 50 * 1024 * 1024,
            files: 50
        },
        fileFilter: (req, file, cb) => {
            file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
            if (file.originalname !== path.basename(file.originalname) || hasPathTraversal(file.originalname)) {
                return cb(new Error('Invalid file name'), false);
            }
            cb(null, true);
        }
    });

    const uploadSingle = multer({
        limits: {
            fileSize: 50 * 1024 * 1024
        },
        storage: multer.diskStorage({
            destination: (req, file, cb) => {
                cb(null, tempUploadsDir);
            },
            filename: (req, file, cb) => {
                const fileName = Buffer.from(file.originalname, 'latin1').toString('utf8');
                if (fileName !== path.basename(fileName) || hasPathTraversal(fileName)) {
                    return cb(new Error('Invalid file name'), null);
                }
                cb(null, fileName);
            }
        })
    });

    return {
        upload,
        uploadSingle,
        uploadRoot,
        tempUploadsDir
    };
}

module.exports = createUploadConfig;
