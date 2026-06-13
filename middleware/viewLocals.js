const { Account, Permission } = require('../models');
const { PERMISSIONS } = require('../constants/permissions');

function createViewLocalsMiddleware() {
    return async (req, res, next) => {
        res.locals.username = req.session.user ? req.session.user.username : null;

        if (req.session.user) {
            try {
                const userLevel = req.session.user.level;
                const permission = await Permission.findOne({ level: userLevel });
                let userProject = req.session.user.project;

                if (!userProject) {
                    const user = await Account.findById(req.session.user.id).select('project');
                    userProject = user ? user.project : null;
                    req.session.user.project = userProject;
                }

                res.locals.isAdmin = permission && permission.permissions.includes(PERMISSIONS.ADMIN);
                res.locals.hasAccess = permission && permission.permissions.includes(PERMISSIONS.ACCESS);
                res.locals.accessAll = permission && permission.permissions.includes(PERMISSIONS.ACCESS_ALL);
                res.locals.permissions = permission ? permission.permissions : [];
                res.locals.userProject = userProject;
            } catch (error) {
                console.error('Error setting view locals:', error);
                res.locals.isAdmin = false;
                res.locals.hasAccess = false;
                res.locals.accessAll = false;
                res.locals.permissions = [];
            }
        } else {
            res.locals.isAdmin = false;
            res.locals.hasAccess = false;
            res.locals.accessAll = false;
            res.locals.permissions = [];
        }

        res.locals.isLoggedIn = req.session.isLoggedIn;
        next();
    };
}

module.exports = createViewLocalsMiddleware;
