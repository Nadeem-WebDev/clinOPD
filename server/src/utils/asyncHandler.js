/**
 * Wraps an async function to catch errors and pass them to Express error middleware.
 * Usage: export const myHandler = asyncHandler(async (req, res, next) => { ... })
 */
export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next)
}