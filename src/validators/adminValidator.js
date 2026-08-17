const { body } = require('express-validator');

const updateUserRoleValidator = [
  body('role')
    .trim()
    .notEmpty()
    .withMessage('Role is required')
    .isIn(['supporter', 'creator', 'admin'])
    .withMessage('Role must be one of: supporter, creator, admin'),
];

module.exports = {
  updateUserRoleValidator,
};
