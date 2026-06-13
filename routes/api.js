const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();
const fileExplorerRoot = path.resolve(process.env.FILE_EXPLORER_ROOT || path.join(__dirname, ".."));

function isInsideExplorerRoot(targetPath) {
    const relativePath = path.relative(fileExplorerRoot, targetPath);
    return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
}

router.get("/files", (req, res) => {
    const requestedPath = path.resolve(req.query.path || fileExplorerRoot);

    if (!isInsideExplorerRoot(requestedPath)) {
        return res.status(403).json({ error: "Path is outside the allowed file explorer root" });
    }

    try {
        const items = fs.readdirSync(requestedPath, { withFileTypes: true });
        const parent = path.dirname(requestedPath);

        res.json({
            parent: requestedPath !== fileExplorerRoot ? parent : null,
            root: fileExplorerRoot,
            items: items.map(item => ({
                name: item.name,
                path: path.join(requestedPath, item.name),
                isDirectory: item.isDirectory()
            }))
        });
    } catch (error) {
        console.error("Error reading directory:", error);
        res.status(500).json({ error: "Unable to read directory" });
    }
});

module.exports = router;
