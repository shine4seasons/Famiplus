const express = require('express');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const { Files, Folder } = require('../models');
const { isAuthenticated, requirePermission } = require('../middleware/auth');
const { requireProjectAccess, requireProjectMutationAccess } = require('../middleware/projectAccess');
const { hasPathTraversal } = require('../utils/security');
const { buildFolderFullPath, escapeRegex, normalizeProjectPath, sanitizeEntryName } = require('../utils/filePaths');
const { PERMISSIONS } = require('../constants/permissions');

function createFileRoutes({ getGfs, upload, uploadSingle }) {
    const router = express.Router();

    function requireGfs(res) {
        const gfs = getGfs();
        if (!gfs) {
            res.status(503).json({ message: 'File storage is not ready yet' });
            return null;
        }
        return gfs;
    }

    function cleanupFiles(files) {
        for (const file of files || []) {
            if (file.path && fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
            }
        }
    }

    function getUserId(req) {
        return req.session.user ? req.session.user.id : null;
    }

    function normalizeSelectedItems(projectName, selectedItems) {
        const normalizedItems = [];

        for (const item of selectedItems || []) {
            const normalizedPath = normalizeProjectPath(projectName, item.path);
            const safeName = sanitizeEntryName(item.name);
            if (!normalizedPath || !safeName) {
                return { error: 'Invalid item path or name' };
            }

            if (item.type === 'folder') {
                const folderPath = buildFolderFullPath(projectName, normalizedPath, safeName);
                if (!folderPath) {
                    return { error: 'Invalid folder path' };
                }
                normalizedItems.push({ ...item, name: safeName, path: normalizedPath, folderPath });
            } else if (item.type === 'file') {
                normalizedItems.push({ ...item, name: safeName, path: normalizedPath });
            } else {
                return { error: 'Invalid item type' };
            }
        }

        return { items: normalizedItems };
    }

    router.delete('/delete-files', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
        const { projectName, files } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (!files || files.length === 0) {
            return res.status(400).json({ message: 'No files selected for deletion.' });
        }
        if (hasPathTraversal(projectName) || files.some(file => hasPathTraversal(file))) {
            return res.status(400).json({ message: 'Invalid path provided.' });
        }
        if (!(await requireProjectMutationAccess(req, res, projectName))) return;

        try {
            const gridFiles = await gfs.find({
                'metadata.projectName': projectName,
                filename: { $in: files }
            }).toArray();

            for (const file of gridFiles) {
                try {
                    await gfs.delete(file._id);
                } catch (error) {
                    console.warn(`Skipping GridFS delete for ${file.filename}:`, error.message);
                }
            }

            await Files.deleteMany({
                projectName,
                filename: { $in: files }
            });

            res.json({ message: 'Items deleted successfully' });
        } catch (error) {
            console.error('Error deleting files:', error);
            res.status(500).json({ message: 'Error deleting files' });
        }
    });

    router.post('/download-selected', isAuthenticated, requirePermission(PERMISSIONS.ACCESS, PERMISSIONS.ACCESS_ALL), async (req, res) => {
        const { projectName, selectedItems } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (!selectedItems || selectedItems.length === 0) {
            return res.status(400).json({ message: 'No items selected for download.' });
        }
        if (hasPathTraversal(projectName) || selectedItems.some(item => hasPathTraversal(item.path) || hasPathTraversal(item.name))) {
            return res.status(400).json({ message: 'Invalid path provided.' });
        }
        if (!(await requireProjectAccess(req, res, projectName))) return;

        const normalizedSelection = normalizeSelectedItems(projectName, selectedItems);
        if (normalizedSelection.error) {
            return res.status(400).json({ message: normalizedSelection.error });
        }

        try {
            const zipFileName = `${projectName}-selected-files.zip`;
            res.setHeader('Content-Disposition', `attachment; filename=${zipFileName}`);
            res.setHeader('Content-Type', 'application/zip');

            const archive = archiver('zip', { zlib: { level: 9 } });
            archive.pipe(res);

            for (const item of normalizedSelection.items) {
                if (item.type === 'folder') {
                    const files = await gfs.find({
                        'metadata.projectName': projectName,
                        'metadata.path': { $regex: `^${escapeRegex(item.folderPath)}` }
                    }).toArray();

                    for (const file of files) {
                        const downloadStream = gfs.openDownloadStream(file._id);
                        const relativePath = file.metadata.path.replace(`${projectName}/`, '') + file.filename;
                        archive.append(downloadStream, { name: relativePath });
                    }
                } else {
                    const file = await gfs.find({
                        'metadata.projectName': projectName,
                        'metadata.path': item.path,
                        filename: item.name
                    }).toArray();

                    if (file.length > 0) {
                        const downloadStream = gfs.openDownloadStream(file[0]._id);
                        const relativePath = item.path.replace(`${projectName}/`, '') + file[0].filename;
                        archive.append(downloadStream, { name: relativePath });
                    }
                }
            }

            await archive.finalize();
        } catch (error) {
            console.error('Error creating ZIP archive:', error);
            res.status(500).json({ message: 'Error creating ZIP archive.', error });
        }
    });

    router.post('/save-folder', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), async (req, res) => {
        const { folderName, projectName, path: folderPath, createdAt } = req.body;
        const safeFolderName = sanitizeEntryName(folderName);
        const normalizedFolderPath = normalizeProjectPath(projectName, folderPath);

        if (!folderName || !projectName) {
            return res.status(400).json({ message: 'Folder name and project name are required.' });
        }
        if (!safeFolderName || !normalizedFolderPath) {
            return res.status(400).json({ message: 'Invalid folder path.' });
        }
        if (!(await requireProjectMutationAccess(req, res, projectName))) return;

        try {
            const fullPath = buildFolderFullPath(projectName, normalizedFolderPath, safeFolderName);
            if (!fullPath) {
                return res.status(400).json({ message: 'Invalid folder path.' });
            }

            const existingFolder = await Folder.findOne({
                projectName,
                $or: [
                    { path: normalizedFolderPath, folderName: safeFolderName },
                    { fullPath }
                ]
            });

            if (existingFolder) {
                return res.status(409).json({ message: 'Folder already exists in this location.' });
            }

            const newFolder = new Folder({
                folderName: safeFolderName,
                projectName,
                path: normalizedFolderPath,
                fullPath,
                createdBy: getUserId(req),
                createdAt,
                updatedAt: new Date()
            });

            await newFolder.save();
            res.status(201).json({ message: 'Folder created successfully', folder: newFolder });
        } catch (error) {
            console.error('Error creating folder:', error);
            res.status(500).json({ message: 'Error creating folder', error: error.message });
        }
    });

    router.get('/project-folders/:projectName', isAuthenticated, async (req, res) => {
        const { projectName } = req.params;
        const { path: folderPath } = req.query;

        try {
            if (!(await requireProjectAccess(req, res, projectName))) return;

            const query = { projectName };
            if (folderPath) {
                const normalizedFolderPath = normalizeProjectPath(projectName, folderPath);
                if (!normalizedFolderPath) {
                    return res.status(400).json({ message: 'Invalid folder path' });
                }
                query.path = normalizedFolderPath;
            }

            const folders = await Folder.find(query).sort({ folderName: 1 });
            res.json(folders);
        } catch (error) {
            console.error('Error fetching folders:', error);
            res.status(500).json({ message: 'Error fetching folders', error: error.message });
        }
    });

    router.post('/upload-file', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), uploadSingle.single('file'), async (req, res) => {
        if (!req.file) {
            return res.status(400).json({ message: 'No file uploaded' });
        }

        const gfs = requireGfs(res);
        if (!gfs) return;
        const { projectName, currentPath } = req.body;
        const filename = sanitizeEntryName(req.file.originalname);
        const filePath = normalizeProjectPath(projectName, currentPath);
        if (!filename || !filePath) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ message: 'Invalid upload path' });
        }
        if (!(await requireProjectMutationAccess(req, res, projectName))) {
            fs.unlinkSync(req.file.path);
            return;
        }

        try {
            const existingFile = await Files.findOne({ projectName, path: filePath, filename });
            if (existingFile) {
                fs.unlinkSync(req.file.path);
                return res.status(409).json({ message: 'File already exists in this location' });
            }

            const readStream = fs.createReadStream(req.file.path);
            const uploadStream = gfs.openUploadStream(filename, {
                metadata: {
                    projectName,
                    path: filePath,
                    size: req.file.size,
                    mimeType: req.file.mimetype,
                    uploadedBy: getUserId(req),
                    uploadDate: new Date()
                }
            });

            readStream.pipe(uploadStream);

            uploadStream.on('finish', async () => {
                fs.unlinkSync(req.file.path);

                const newFile = new Files({
                    filename,
                    path: filePath,
                    projectName,
                    gridFsId: uploadStream.id,
                    size: req.file.size,
                    mimeType: req.file.mimetype,
                    uploadedBy: getUserId(req),
                    uploadedAt: new Date(),
                    updatedAt: new Date()
                });
                await newFile.save();

                res.status(200).json({ message: 'File uploaded successfully' });
            });
        } catch (error) {
            console.error('File is failed to be uploaded:', error);
            if (req.file && req.file.path && fs.existsSync(req.file.path)) {
                fs.unlinkSync(req.file.path);
            }
            res.status(500).json({ message: 'File is failed to be uploaded', error: error.message });
        }
    });

    router.post('/upload-files', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), upload.array('files'), async (req, res) => {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ message: 'No files uploaded' });
        }

        const gfs = requireGfs(res);
        if (!gfs) return;
        const { projectName, currentPath } = req.body;
        const filePath = normalizeProjectPath(projectName, currentPath);
        if (!projectName) {
            cleanupFiles(req.files);
            return res.status(400).json({ message: 'Project name is required' });
        }
        if (!filePath) {
            cleanupFiles(req.files);
            return res.status(400).json({ message: 'Invalid upload path' });
        }
        if (!(await requireProjectMutationAccess(req, res, projectName))) {
            cleanupFiles(req.files);
            return;
        }

        const uploadedFiles = [];
        const errors = [];

        try {
            const sanitizedFiles = req.files.map(file => ({
                ...file,
                originalname: sanitizeEntryName(file.originalname)
            }));
            if (sanitizedFiles.some(file => !file.originalname)) {
                cleanupFiles(req.files);
                return res.status(400).json({ message: 'Invalid file name' });
            }

            const duplicateFile = await Files.findOne({
                projectName,
                path: filePath,
                filename: { $in: sanitizedFiles.map(file => file.originalname) }
            });
            if (duplicateFile) {
                cleanupFiles(req.files);
                return res.status(409).json({ message: `File already exists: ${duplicateFile.filename}` });
            }

            for (const file of sanitizedFiles) {
                const readStream = fs.createReadStream(file.path);
                const uploadStream = gfs.openUploadStream(file.originalname, {
                    metadata: {
                        projectName,
                        path: filePath,
                        size: file.size,
                        mimeType: file.mimetype,
                        uploadedBy: getUserId(req),
                        uploadDate: new Date()
                    }
                });

                await new Promise((resolve, reject) => {
                    readStream.pipe(uploadStream)
                        .on('finish', async () => {
                            try {
                                const newFile = new Files({
                                    filename: file.originalname,
                                    path: filePath,
                                    projectName,
                                    gridFsId: uploadStream.id,
                                    size: file.size,
                                    mimeType: file.mimetype,
                                    uploadedBy: getUserId(req),
                                    uploadedAt: new Date(),
                                    updatedAt: new Date()
                                });
                                await newFile.save();
                                uploadedFiles.push(file.originalname);
                                fs.unlinkSync(file.path);
                                resolve();
                            } catch (err) {
                                reject(err);
                            }
                        })
                        .on('error', (error) => {
                            errors.push({ file: file.originalname, error: error.message });
                            reject(error);
                        });
                });
            }

            if (errors.length > 0) {
                res.status(207).json({
                    message: 'Some files failed to upload',
                    success: uploadedFiles,
                    errors
                });
            } else {
                res.status(200).json({
                    message: 'All files uploaded successfully',
                    files: uploadedFiles
                });
            }
        } catch (error) {
            console.error('File is failed to be uploadeds:', error);
            cleanupFiles(req.files);
            res.status(500).json({
                message: 'File is failed to be uploaded',
                error: error.message
            });
        }
    });

    router.post('/download-files', isAuthenticated, requirePermission(PERMISSIONS.ACCESS, PERMISSIONS.ACCESS_ALL), async (req, res) => {
        const { selectedItems, projectName } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (!selectedItems || selectedItems.length === 0) {
            return res.status(400).json({ message: 'No items selected for download' });
        }
        if (hasPathTraversal(projectName) || selectedItems.some(item => hasPathTraversal(item.path) || hasPathTraversal(item.name))) {
            return res.status(400).json({ message: 'Invalid path provided' });
        }
        if (!(await requireProjectAccess(req, res, projectName))) return;

        const normalizedSelection = normalizeSelectedItems(projectName, selectedItems);
        if (normalizedSelection.error) {
            return res.status(400).json({ message: normalizedSelection.error });
        }

        try {
            const archive = archiver('zip', { zlib: { level: 9 } });

            res.attachment(`${projectName}_download.zip`);
            archive.pipe(res);

            for (const item of normalizedSelection.items) {
                if (item.type === 'folder') {
                    const files = await gfs.find({
                        'metadata.projectName': projectName,
                        'metadata.path': { $regex: `^${escapeRegex(item.folderPath)}` }
                    }).toArray();

                    for (const file of files) {
                        const downloadStream = gfs.openDownloadStream(file._id);
                        const relativePath = file.metadata.path.replace(projectName + '/', '') + file.filename;
                        archive.append(downloadStream, { name: relativePath });
                    }
                } else {
                    const file = await gfs.find({
                        'metadata.projectName': projectName,
                        'metadata.path': item.path,
                        filename: item.name
                    }).toArray();

                    if (file.length > 0) {
                        const downloadStream = gfs.openDownloadStream(file[0]._id);
                        const relativePath = item.path.replace(projectName + '/', '') + item.name;
                        archive.append(downloadStream, { name: relativePath });
                    }
                }
            }

            archive.on('error', (err) => {
                throw err;
            });

            await archive.finalize();
        } catch (error) {
            console.error('Items are failed to be downloaded:', error);
            res.status(500).json({ message: 'Items are failed to be downloaded', error: error.message });
        }
    });

    router.post('/delete-items', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
        const { selectedItems, projectName } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (!selectedItems || selectedItems.length === 0) {
            return res.status(400).json({ message: 'No items selected for deletion' });
        }
        if (hasPathTraversal(projectName) || selectedItems.some(item => hasPathTraversal(item.path) || hasPathTraversal(item.name))) {
            return res.status(400).json({ message: 'Invalid path provided' });
        }
        if (!(await requireProjectMutationAccess(req, res, projectName))) return;

        const normalizedSelection = normalizeSelectedItems(projectName, selectedItems);
        if (normalizedSelection.error) {
            return res.status(400).json({ message: normalizedSelection.error });
        }

        try {
            for (const item of normalizedSelection.items) {
                if (item.type === 'folder') {
                    const filesInFolder = await gfs.find({
                        'metadata.projectName': projectName,
                        'metadata.path': { $regex: `^${escapeRegex(item.folderPath)}` }
                    }).toArray();

                    for (const file of filesInFolder) {
                        await gfs.delete(file._id);
                    }

                    await Folder.deleteMany({
                        projectName,
                        $or: [
                            { path: { $regex: `^${escapeRegex(item.folderPath)}` } },
                            { path: item.path, folderName: item.name },
                            { fullPath: { $regex: `^${escapeRegex(item.folderPath)}` } }
                        ]
                    });

                    await Files.deleteMany({
                        projectName,
                        path: { $regex: `^${escapeRegex(item.folderPath)}` }
                    });
                } else if (item.type === 'file') {
                    const file = await gfs.find({
                        'metadata.projectName': projectName,
                        'metadata.path': item.path,
                        filename: item.name
                    }).toArray();

                    if (file.length > 0) {
                        await gfs.delete(file[0]._id);
                        await Files.deleteMany({
                            projectName,
                            path: item.path,
                            filename: item.name
                        });
                    }
                }
            }

            res.status(200).json({ message: 'Items deleted successfully' });
        } catch (error) {
            console.error('Error deleting items:', error);
            res.status(500).json({ message: 'Error deleting items' });
        }
    });

    router.post('/download-single-file', isAuthenticated, requirePermission(PERMISSIONS.ACCESS, PERMISSIONS.ACCESS_ALL), async (req, res) => {
        const { fileName, filePath, projectName } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (hasPathTraversal(fileName) || hasPathTraversal(filePath) || hasPathTraversal(projectName)) {
            return res.status(400).json({ message: 'Invalid path provided' });
        }
        if (!(await requireProjectAccess(req, res, projectName))) return;

        try {
            const normalizedFilePath = normalizeProjectPath(projectName, filePath);
            if (!normalizedFilePath) {
                return res.status(400).json({ message: 'Invalid file path' });
            }

            const file = await gfs.find({
                'metadata.projectName': projectName,
                'metadata.path': normalizedFilePath,
                'filename': fileName
            }).toArray();

            if (!file || file.length === 0) {
                return res.status(404).json({ message: 'File not found' });
            }

            const downloadStream = gfs.openDownloadStream(file[0]._id);
            res.set('Content-Type', 'application/octet-stream');
            res.set('Content-Disposition', `attachment; filename="${fileName}"`);

            downloadStream.on('error', (error) => {
                console.error('Error in download stream:', error);
                res.status(500).end();
            });

            downloadStream.on('end', () => {
                res.end();
            });

            downloadStream.pipe(res);
        } catch (error) {
            console.error('Error downloading file:', error);
            res.status(500).json({ message: 'Error downloading file' });
        }
    });

    router.post('/rename-item', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), async (req, res) => {
        const { oldName, newName, type, projectName, currentPath } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (hasPathTraversal(oldName) || hasPathTraversal(newName) || hasPathTraversal(projectName) || hasPathTraversal(currentPath)) {
            return res.status(400).json({ success: false, message: 'Invalid path provided' });
        }
        if (!(await requireProjectMutationAccess(req, res, projectName))) return;

        try {
            if (type === 'folder') {
                const safeOldName = sanitizeEntryName(oldName);
                const safeNewName = sanitizeEntryName(newName);
                const normalizedCurrentPath = normalizeProjectPath(projectName, currentPath);
                if (!safeOldName || !safeNewName || !normalizedCurrentPath) {
                    return res.status(400).json({ success: false, message: 'Invalid folder name or path' });
                }
                if (safeOldName === safeNewName) {
                    return res.status(400).json({ success: false, message: 'New folder name must be different' });
                }

                const oldFolderPath = buildFolderFullPath(projectName, normalizedCurrentPath, safeOldName);
                const newFolderPath = buildFolderFullPath(projectName, normalizedCurrentPath, safeNewName);
                if (!oldFolderPath || !newFolderPath) {
                    return res.status(400).json({ success: false, message: 'Invalid folder path' });
                }

                const sourceFolder = await Folder.findOne({
                    folderName: safeOldName,
                    projectName,
                    path: normalizedCurrentPath
                });
                if (!sourceFolder) {
                    return res.status(404).json({ success: false, message: 'Folder not found' });
                }

                const existingFolder = await Folder.findOne({
                    projectName,
                    _id: { $ne: sourceFolder._id },
                    $or: [
                        { folderName: safeNewName, path: normalizedCurrentPath },
                        { fullPath: newFolderPath }
                    ]
                });
                if (existingFolder) {
                    return res.status(409).json({ success: false, message: 'Folder already exists in this location' });
                }

                await Folder.findByIdAndUpdate(sourceFolder._id, {
                    $set: {
                        folderName: safeNewName,
                        fullPath: newFolderPath,
                        updatedAt: new Date()
                    }
                });

                const nestedFolders = await Folder.find({
                    projectName,
                    path: { $regex: `^${escapeRegex(oldFolderPath)}` }
                });

                for (const folder of nestedFolders) {
                    const newPath = folder.path.replace(oldFolderPath, newFolderPath);
                    const newFullPath = folder.fullPath
                        ? folder.fullPath.replace(oldFolderPath, newFolderPath)
                        : `${newPath}${folder.folderName}/`;

                    await Folder.findByIdAndUpdate(folder._id, {
                        $set: {
                            path: newPath,
                            fullPath: newFullPath,
                            updatedAt: new Date()
                        }
                    });
                }

                const nestedFiles = await gfs.find({
                    'metadata.projectName': projectName,
                    'metadata.path': { $regex: `^${escapeRegex(oldFolderPath)}` }
                }).toArray();

                for (const file of nestedFiles) {
                    const newFileMetadata = {
                        ...file.metadata,
                        path: file.metadata.path.replace(oldFolderPath, newFolderPath),
                        updatedAt: new Date()
                    };

                    const readStream = gfs.openDownloadStream(file._id);
                    const uploadStream = gfs.openUploadStream(file.filename, {
                        metadata: newFileMetadata
                    });

                    await new Promise((resolve, reject) => {
                        readStream.pipe(uploadStream)
                            .on('finish', resolve)
                            .on('error', reject);
                    });

                    await gfs.delete(file._id);
                }

                const filesToUpdate = await Files.find({
                    projectName,
                    path: { $regex: `^${escapeRegex(oldFolderPath)}` }
                });
                for (const fileRecord of filesToUpdate) {
                    fileRecord.path = fileRecord.path.replace(oldFolderPath, newFolderPath);
                    fileRecord.updatedAt = new Date();
                    await fileRecord.save();
                }

                res.json({ success: true });
            } else if (type === 'file') {
                const safeOldName = sanitizeEntryName(oldName);
                const safeNewName = sanitizeEntryName(newName);
                const normalizedCurrentPath = normalizeProjectPath(projectName, currentPath);
                if (!safeOldName || !safeNewName || !normalizedCurrentPath) {
                    return res.status(400).json({ success: false, message: 'Invalid file name or path' });
                }
                if (safeOldName === safeNewName) {
                    return res.status(400).json({ success: false, message: 'New file name must be different' });
                }
                const duplicateFile = await Files.findOne({
                    filename: safeNewName,
                    projectName,
                    path: normalizedCurrentPath
                });
                if (duplicateFile) {
                    return res.status(409).json({ success: false, message: 'File already exists in this location' });
                }

                const file = await gfs.find({
                    'metadata.projectName': projectName,
                    'metadata.path': normalizedCurrentPath,
                    'filename': safeOldName
                }).toArray();

                if (file.length === 0) {
                    return res.status(404).json({ success: false, message: 'File not found' });
                }

                const readStream = gfs.openDownloadStream(file[0]._id);
                const uploadStream = gfs.openUploadStream(safeNewName, {
                    metadata: {
                        projectName,
                        path: normalizedCurrentPath,
                        size: file[0].length,
                        mimeType: file[0].contentType || file[0].metadata?.mimeType,
                        uploadedBy: file[0].metadata?.uploadedBy,
                        uploadDate: new Date()
                    }
                });

                readStream.pipe(uploadStream);

                uploadStream.on('finish', async () => {
                    await gfs.delete(file[0]._id);

                    await Files.findOneAndUpdate(
                        { filename: safeOldName, projectName, path: normalizedCurrentPath },
                        {
                            $set: {
                                filename: safeNewName,
                                gridFsId: uploadStream.id,
                                updatedAt: new Date()
                            }
                        }
                    );

                    res.json({ success: true });
                });
            } else {
                res.status(400).json({ success: false, message: 'Invalid item type' });
            }
        } catch (error) {
            console.error('Error renaming item:', error);
            res.status(500).json({ success: false, message: 'Error renaming item' });
        }
    });

    return router;
}

module.exports = createFileRoutes;
