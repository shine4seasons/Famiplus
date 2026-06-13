const { Permission } = require('../models');
const { LEVELS, PERMISSIONS } = require('../constants/permissions');

function wantsJson(req) {
    return req.xhr ||
        req.path.startsWith('/api') ||
        req.is('application/json') ||
        (req.accepts('json') && !req.accepts('html'));
}

function isAuthenticated(req, res, next) {
    if (req.session.isLoggedIn) {
        return next();
    }
    if (wantsJson(req)) {
        return res.status(401).json({ message: 'Authentication required' });
    }
    res.redirect('/login');
}

function denyAccess(req, res) {
    if (wantsJson(req)) {
        return res.status(403).json({ message: 'You do not have permission to perform this action' });
    }
    return res.redirect('/');
}

async function isAdmin(req, res, next) {
    if (req.session.user) {
        try {
            const userLevel = req.session.user.level;
            const permission = await Permission.findOne({ level: userLevel });

            if (permission && permission.permissions.includes(PERMISSIONS.ADMIN)) {
                return next();
            }
        } catch (error) {
            console.error('Error checking admin permissions:', error);
        }
    }
    denyAccess(req, res);
}

function hasBasicAccess(req, res, next) {
    const allowedPages = ['folder-management', 'completed-projects', 'reports'];
    const currentPage = req.path.split('/')[1];
    if (allowedPages.includes(currentPage) || (req.session.user && req.session.user.level === LEVELS.ADMIN)) {
        return next();
    }
    res.redirect('/');
}

function requirePermission(...requiredPermissions) {
    return async (req, res, next) => {
        if (!req.session.user) {
            return isAuthenticated(req, res, next);
        }

        try {
            const permission = await Permission.findOne({ level: req.session.user.level });
            const permissions = permission ? permission.permissions : [];
            const hasPermission = permissions.includes(PERMISSIONS.ADMIN) ||
                requiredPermissions.some(requiredPermission => permissions.includes(requiredPermission));

            if (hasPermission) {
                return next();
            }
        } catch (error) {
            console.error('Error checking permissions:', error);
        }

        denyAccess(req, res);
    };
}

module.exports = {
    isAuthenticated,
    isAdmin,
    hasBasicAccess,
    requirePermission
};
