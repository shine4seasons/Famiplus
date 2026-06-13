const path = require('path');
const { hasPathTraversal } = require('./security');

const invalidNamePattern = /[<>:"/\\|?*\x00-\x1F]/;

function sanitizeEntryName(name) {
    if (typeof name !== 'string') {
        return null;
    }

    const trimmedName = name.trim();
    if (!trimmedName || trimmedName === '.' || trimmedName === '..') {
        return null;
    }

    if (invalidNamePattern.test(trimmedName) || hasPathTraversal(trimmedName)) {
        return null;
    }

    return trimmedName;
}

function normalizeProjectPath(projectName, rawPath) {
    const safeProjectName = sanitizeEntryName(projectName);
    if (!safeProjectName) {
        return null;
    }

    const basePath = `${safeProjectName}/`;
    if (!rawPath) {
        return basePath;
    }

    const normalizedPath = String(rawPath).replace(/\\/g, '/').replace(/\/+/g, '/');
    if (hasPathTraversal(normalizedPath) || path.isAbsolute(normalizedPath)) {
        return null;
    }

    const withTrailingSlash = normalizedPath.endsWith('/') ? normalizedPath : `${normalizedPath}/`;
    if (!withTrailingSlash.startsWith(basePath)) {
        return null;
    }

    return withTrailingSlash;
}

function buildFolderFullPath(projectName, parentPath, folderName) {
    const safeFolderName = sanitizeEntryName(folderName);
    const normalizedParentPath = normalizeProjectPath(projectName, parentPath);
    if (!safeFolderName || !normalizedParentPath) {
        return null;
    }

    return `${normalizedParentPath}${safeFolderName}/`;
}

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
    buildFolderFullPath,
    escapeRegex,
    normalizeProjectPath,
    sanitizeEntryName
};
