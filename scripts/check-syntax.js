const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const roots = [
    'app.js',
    'constants',
    'config',
    'middleware',
    'models',
    'routes',
    'scripts',
    'utils'
];

function collectJsFiles(targetPath, files = []) {
    const absolutePath = path.resolve(targetPath);
    if (!fs.existsSync(absolutePath)) {
        return files;
    }

    const stat = fs.statSync(absolutePath);
    if (stat.isFile()) {
        if (absolutePath.endsWith('.js')) {
            files.push(absolutePath);
        }
        return files;
    }

    for (const entry of fs.readdirSync(absolutePath)) {
        collectJsFiles(path.join(absolutePath, entry), files);
    }

    return files;
}

const files = roots.flatMap(root => collectJsFiles(root)).sort();

for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', file], {
        stdio: 'inherit'
    });

    if (result.status !== 0) {
        process.exit(result.status || 1);
    }
}

console.log(`Checked ${files.length} JavaScript files.`);
