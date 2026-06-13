const mongoose = require('mongoose');

function isValidObjectId(value) {
    return mongoose.isValidObjectId(value);
}

function hasInvalidObjectId(values) {
    return !Array.isArray(values) || values.some(value => !isValidObjectId(value));
}

module.exports = {
    isValidObjectId,
    hasInvalidObjectId
};
