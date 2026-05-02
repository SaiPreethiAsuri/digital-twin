import React from 'react';
import './Input.css';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, className = '', ...props }) => {
  return (
    <div className={`input-wrapper ${error ? 'has-error' : ''} ${className}`}>
      <label className="label-sm">{label}</label>
      <input className="input-field" {...props} />
      {error && <span className="input-error body-sm">{error}</span>}
    </div>
  );
};
