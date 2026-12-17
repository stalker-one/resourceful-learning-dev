import csurf from 'csurf';
import cookieParser from 'cookie-parser';

const isProduction = process.env.NODE_ENV === 'production';

// Configure CSRF protection (available for routes that opt in)
const csrfProtection = csurf({
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'lax' : 'lax',
  },
});

// Middleware to handle CSRF errors
const handleCsrfError = (err, req, res, next) => {
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({
      message: 'Invalid or missing CSRF token',
      error: 'CSRF attack detected'
    });
  }
  next(err);
};

export { cookieParser, csrfProtection, handleCsrfError }; 