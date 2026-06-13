const crypto = require('crypto');
const path = require('path');
const { promisify } = require('util');

const scryptAsync = promisify(crypto.scrypt);

function cleanText(value) {
    return typeof value === 'string' ? value.trim() : value;
}

function hasPathTraversal(value) {
    return typeof value === 'string' && (value.includes('..') || path.isAbsolute(value));
}

async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derivedKey = await scryptAsync(password, salt, 64);
    return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedPassword) {
    if (!storedPassword) {
        return false;
    }

    if (!storedPassword.startsWith('scrypt$')) {
        return password === storedPassword;
    }

    const parts = storedPassword.split('$');
    if (parts.length !== 3) {
        return false;
    }

    const [, salt, storedHash] = parts;
    const derivedKey = await scryptAsync(password, salt, 64);
    const storedBuffer = Buffer.from(storedHash, 'hex');

    return storedBuffer.length === derivedKey.length && crypto.timingSafeEqual(storedBuffer, derivedKey);
}

module.exports = {
    cleanText,
    hasPathTraversal,
    hashPassword,
    verifyPassword
};
