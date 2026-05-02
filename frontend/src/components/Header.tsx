import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import './Header.css';

const tabs = [
  { name: 'Dashboard', path: '/dashboard' },
  { name: 'Analytics', path: '/dashboard/analytics' },
  { name: 'My Profile', path: '/dashboard/profile' },
];

export const Header: React.FC = () => {
  const navigate = useNavigate();

  return (
    <nav className="top-nav">
      <div className="top-nav-container">
        <div className="top-nav-left">
          <span className="top-nav-brand">TwinMind</span>
        </div>
        
        <div className="top-nav-right">
          <div className="top-nav-links">
            {tabs.map(tab => (
              <NavLink 
                key={tab.name}
                to={tab.path}
                end={tab.path === '/dashboard'}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                {tab.name}
              </NavLink>
            ))}
          </div>
          
          <div className="top-nav-actions">
            <button className="action-btn">
              <span className="material-symbols-outlined">notifications</span>
            </button>
            <button 
              className="action-btn"
              onClick={() => {
                localStorage.clear();
                navigate('/auth');
              }}
            >
              <span className="material-symbols-outlined">logout</span>
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
};
