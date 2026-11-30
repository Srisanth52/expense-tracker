
const errorHandler = (err, req, res, next) => {
  // Log detailed error information only on the server
  console.error("API Error:", err.stack || err.message);

  // Mongoose invalid ObjectId or casting error
  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "Invalid ID or data format",
    });
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map(
      (error) => error.message
    );

    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: messages,
    });
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Duplicate data detected",
    });
  }

  // Invalid JSON request body
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body",
    });
  }

  // Safely handle explicitly defined client errors (4xx)
  const statusCode =
    Number.isInteger(err.status) && err.status >= 400 && err.status < 500
      ? err.status
      : 500;

  const message =
    statusCode < 500 && typeof err.message === "string"
      ? err.message
      : "Internal server error";

  return res.status(statusCode).json({
    success: false,
    message,
  });
};

module.exports = errorHandler;
