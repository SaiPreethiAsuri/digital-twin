import React from 'react';
import './ProgressIndicator.css';

interface ProgressIndicatorProps {
  progress: number; // 0 to 100
  className?: string;
}

export const ProgressIndicator: React.FC<ProgressIndicatorProps> = ({ progress, className = '' }) => {
  const safeProgress = Math.min(100, Math.max(0, progress));

  return (
    <div className={`progress-track ${className}`}>
      <div 
        className="progress-fill" 
        style={{ width: `${safeProgress}%` }}
      >
        <div className="progress-glow"></div>
      </div>
    </div>
  );
};
