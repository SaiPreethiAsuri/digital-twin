import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Auth.css';

export const Auth: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const endpoint = activeTab === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload = activeTab === 'login' ? { email, password } : { email, password, name };

    try {
      const response = await fetch(`http://localhost:5000${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong');
      }

      // Store user details in localStorage on success
      localStorage.setItem('userId', data.userId);
      localStorage.setItem('userName', data.name || '');
      localStorage.setItem('isLoggedIn', 'true');
      
      const targetPath = activeTab === 'signup' ? '/dashboard/profile' : '/dashboard';
      navigate(targetPath);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="auth-fullscreen font-body">
      {/* Background Decoration */}
      <div className="auth-bg-decoration">
        <div className="auth-glow-primary"></div>
        <div className="auth-glow-secondary"></div>
      </div>
      
      {/* Modal Container */}
      <div className="auth-container card-lowest">
        
        {/* Branding Side */}
        <div className="auth-branding">
          <div>
            <div className="auth-brand-logo">
              <span className="material-symbols-outlined auth-icon-large">auto_awesome</span>
              <h1 className="auth-brand-title">TwinMind</h1>
            </div>
            <h2 className="auth-brand-headline">Your space for deep focus and intentional progress.</h2>
            <p className="auth-brand-desc">Join a community dedicated to cognitive clarity and mastery through curated learning experiences with TwinMind.</p>
          </div>
          
          <div className="auth-brand-footer">
            <div className="auth-copyright">© 2024 TwinMind</div>
          </div>
        </div>

        {/* Interface Side */}
        <div className="auth-interface bg-surface">
          <button className="auth-home-link" onClick={() => navigate('/')}>
            Back to Home
          </button>
          
          <div className="auth-tab-wrapper">
            <button 
              className={`auth-tab-btn ${activeTab === 'signup' ? 'active shadow-sm' : ''}`}
              onClick={() => setActiveTab('signup')}
            >
              Sign Up
            </button>
            <button 
              className={`auth-tab-btn ${activeTab === 'login' ? 'active shadow-sm' : ''}`}
              onClick={() => setActiveTab('login')}
            >
              Login
            </button>
          </div>

          <div className="auth-header-content">
            <h3 className="auth-title">
              {activeTab === 'signup' ? 'Create your account' : 'Welcome Back'}
            </h3>
            <p className="auth-subtitle">
              {activeTab === 'signup' 
                ? 'Start your journey into the sanctuary today.' 
                : 'Pick up where you left off.'}
            </p>
          </div>

          {error && <div className="auth-error-message">{error}</div>}



          <form onSubmit={handleSubmit} className="auth-form-fields">
            {activeTab === 'signup' && (
              <div className="auth-input-group">
                <label className="auth-input-label">Name</label>
                <div className="auth-input-wrapper">
                  <div className="auth-input-icon">
                    <span className="material-symbols-outlined">person</span>
                  </div>
                  <input 
                    type="text" 
                    placeholder="John Doe" 
                    required 
                    className="auth-input-field" 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>
            )}
            
            <div className="auth-input-group">
              <label className="auth-input-label">Email</label>
              <div className="auth-input-wrapper">
                <div className="auth-input-icon">
                  <span className="material-symbols-outlined">mail</span>
                </div>
                <input 
                  type="email" 
                  placeholder="john@example.com" 
                  required 
                  className="auth-input-field" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="auth-input-group">
              <div className="auth-input-label-row">
                <label className="auth-input-label">Password</label>
                {activeTab === 'login' && (
                  <a href="#" className="auth-forgot-link">Forgot?</a>
                )}
              </div>
              <div className="auth-input-wrapper">
                <div className="auth-input-icon">
                  <span className="material-symbols-outlined">lock</span>
                </div>
                <input 
                  type="password" 
                  placeholder="••••••••" 
                  required 
                  className="auth-input-field" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="auth-submit-wrapper">
              <button type="submit" className="auth-submit-btn" disabled={loading}>
                {loading ? 'Processing...' : (activeTab === 'signup' ? 'Sign up' : 'Log in')}
              </button>
            </div>
          </form>

          {activeTab === 'signup' && (
            <div className="auth-terms">
               <p className="auth-terms-text">
                  By joining, you agree to our <br/>
                  <a href="#">Terms</a> and <a href="#">Privacy Policy</a>.
               </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
