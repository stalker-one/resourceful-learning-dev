import { useState } from 'react';
import { IoEyeOutline, IoEyeOffOutline } from 'react-icons/io5';

const defaultInputClass =
  'block w-full rounded-lg border-indigo-200 bg-white p-2 pr-11 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-300';

export default function PasswordInput({
  id = 'password',
  value,
  onChange,
  required = false,
  autoComplete = 'current-password',
  inputClassName = defaultInputClass,
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="relative mt-1">
      <input
        id={id}
        type={showPassword ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        required={required}
        autoComplete={autoComplete}
        className={inputClassName}
      />
      <button
        type="button"
        onClick={() => setShowPassword((v) => !v)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
        aria-label={showPassword ? 'Hide password' : 'Show password'}
        aria-pressed={showPassword}
      >
        {showPassword ? (
          <IoEyeOffOutline className="w-5 h-5" aria-hidden />
        ) : (
          <IoEyeOutline className="w-5 h-5" aria-hidden />
        )}
      </button>
    </div>
  );
}
