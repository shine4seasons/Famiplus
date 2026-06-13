require('dotenv').config();

const mongoose = require('mongoose');
const connectDatabase = require('../config/database');
const { Files, Folder } = require('../models');
const { buildFolderFullPath, normalizeProjectPath, sanitizeEntryName } = require('../utils/filePaths');

function addCount(map, key) {
    map.set(key, (map.get(key) || 0) + 1);
}

async function backfillFolderTree() {
    await connectDatabase();

    const folders = await Folder.find({});
    const folderPathCounts = new Map();
    const fullPaths = new Set();
    let updated = 0;
    let skipped = 0;

    for (const folder of folders) {
        const safeFolderName = sanitizeEntryName(folder.folderName);
        const normalizedParentPath = normalizeProjectPath(folder.projectName, folder.path);
        const fullPath = buildFolderFullPath(folder.projectName, normalizedParentPath, safeFolderName);

        if (!safeFolderName || !normalizedParentPath || !fullPath) {
            skipped += 1;
            continue;
        }

        addCount(folderPathCounts, `${folder.projectName}|${normalizedParentPath}|${safeFolderName}`);
        fullPaths.add(`${folder.projectName}|${fullPath}`);

        if (
            folder.folderName !== safeFolderName ||
            folder.path !== normalizedParentPath ||
            folder.fullPath !== fullPath
        ) {
            folder.folderName = safeFolderName;
            folder.path = normalizedParentPath;
            folder.fullPath = fullPath;
            folder.updatedAt = new Date();
            await folder.save();
            updated += 1;
        }
    }

    const duplicateFolders = [...folderPathCounts.entries()]
        .filter(([, count]) => count > 1)
        .map(([key, count]) => ({ key, count }));

    const refreshedFolders = await Folder.find({});
    const orphanFolders = [];
    for (const folder of refreshedFolders) {
        const parentPath = normalizeProjectPath(folder.projectName, folder.path);
        const rootPath = normalizeProjectPath(folder.projectName);
        if (parentPath && rootPath && parentPath !== rootPath && !fullPaths.has(`${folder.projectName}|${parentPath}`)) {
            orphanFolders.push({
                id: folder._id.toString(),
                projectName: folder.projectName,
                folderName: folder.folderName,
                path: folder.path
            });
        }
    }

    const orphanFiles = [];
    const files = await Files.find({});
    for (const file of files) {
        const filePath = normalizeProjectPath(file.projectName, file.path);
        const rootPath = normalizeProjectPath(file.projectName);
        if (filePath && rootPath && filePath !== rootPath && !fullPaths.has(`${file.projectName}|${filePath}`)) {
            orphanFiles.push({
                id: file._id.toString(),
                projectName: file.projectName,
                filename: file.filename,
                path: file.path
            });
        }
    }

    console.log(`Folder tree backfill complete. Updated: ${updated}. Skipped: ${skipped}.`);
    console.log(`Duplicate folder keys: ${duplicateFolders.length}.`);
    console.log(`Orphan folders: ${orphanFolders.length}. Orphan files: ${orphanFiles.length}.`);

    if (duplicateFolders.length > 0) {
        console.log('Duplicate folders:', JSON.stringify(duplicateFolders, null, 2));
    }
    if (orphanFolders.length > 0) {
        console.log('Orphan folders:', JSON.stringify(orphanFolders, null, 2));
    }
    if (orphanFiles.length > 0) {
        console.log('Orphan files:', JSON.stringify(orphanFiles, null, 2));
    }

    await mongoose.disconnect();
}

backfillFolderTree().catch(async (error) => {
    console.error('Folder tree backfill failed:', error);
    await mongoose.disconnect();
    process.exit(1);
});
