const { param, body, query } = require("express-validator");
const { isSafePublicImageUrl } = require("../utils/publicImageUrl.js");

const pagination = [
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    query("status").optional().isIn(["draft", "published", "archived"]),
    query("search").optional().trim().isLength({ max: 200 }),
];

const imageUrl = body("imageUrl")
    .optional({ nullable: true })
    .custom((value) => value === null || isSafePublicImageUrl(value))
    .withMessage("imageUrl must be a safe http or https URL without credentials");

const achievementBody = [
    body("title").isString().trim().isLength({ min: 1, max: 200 }),
    body("description").isString().trim().isLength({ min: 1, max: 2000 }),
    imageUrl,
];

module.exports = {
    achievementListValidator: pagination,
    achievementParamValidator: [param("achievementId").isMongoId().withMessage("Invalid achievement ID")],
    achievementCreateValidator: achievementBody,
    achievementUpdateValidator: [
        ...[body("title").optional().isString().trim().isLength({ min: 1, max: 200 })],
        body("description").optional().isString().trim().isLength({ min: 1, max: 2000 }),
        imageUrl,
        body("status").optional().isIn(["draft", "published", "archived"]),
    ],
};
