const { Permission } = require('../models');
const { PERMISSIONS } = require('../constants/permissions');

async function getUserPermissions(req) {
    if (!req.session.user) {
        return [];
    }

    const permission = await Permission.findOne({ level: req.session.user.level });
    return permission ? permission.permissions : [];
}

async function canAccessProject(req, projectName) {
    const permissions = await getUserPermissions(req);

    if (permissions.includes(PERMISSIONS.ADMIN) || permissions.includes(PERMISSIONS.ACCESS_ALL)) {
        return true;
    }

    return permissions.includes(PERMISSIONS.ACCESS) &&
        req.session.user &&
        req.session.user.project === projectName;
}

async function canMutateProject(req, projectName) {
    const permissions = await getUserPermissions(req);

    if (permissions.includes(PERMISSIONS.ADMIN) || permissions.includes(PERMISSIONS.ACCESS_ALL)) {
        return true;
    }

    return req.session.user && req.session.user.project === projectName;
}

async function requireProjectAccess(req, res, projectName) {
    const allowed = await canAccessProject(req, projectName);
    if (!allowed) {
        res.status(403).json({ message: 'You do not have access to this project' });
        return false;
    }
    return true;
}

async function requireProjectMutationAccess(req, res, projectName) {
    const allowed = await canMutateProject(req, projectName);
    if (!allowed) {
        res.status(403).json({ message: 'You cannot modify this project' });
        return false;
    }
    return true;
}

module.exports = {
    canAccessProject,
    canMutateProject,
    requireProjectAccess,
    requireProjectMutationAccess
};
