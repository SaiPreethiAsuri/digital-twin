import React, { useState, useEffect } from 'react';
import { useToast } from '../../context/ToastContext';
import './Profile.css';

export const Profile: React.FC = () => {
  const [userName, setUserName] = useState(localStorage.getItem('userName') || 'User');
  const [phone, setPhone] = useState(localStorage.getItem('userPhone') || '');
  const [selectedPref, setSelectedPref] = useState('hybrid'); 
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    const fetchProfile = async () => {
      const userId = localStorage.getItem('userId');
      if (!userId) return;

      try {
        const response = await fetch(`http://localhost:5000/api/user/profile?userId=${userId}`);
        const data = await response.json();
        
        if (response.ok && data) {
          setUserName(data.name || '');
          setPhone(data.phone || '');
          if (data.defaultContentTypes && data.defaultContentTypes.length > 0) {
            setSelectedPref(data.defaultContentTypes[0]);
          }
        }
      } catch (err) {
        console.error('Failed to fetch profile:', err);
      } finally {
        setFetching(false);
      }
    };

    fetchProfile();
  }, []);

  const handleSave = async () => {
    setLoading(true);
    const userId = localStorage.getItem('userId');
    
    try {
      const response = await fetch('http://localhost:5000/api/user/preference', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          name: userName,
          phone: phone,
          defaultContentTypes: [selectedPref]
        }),
      });

      const data = await response.json();
      if (response.ok) {
        localStorage.setItem('userName', userName);
        localStorage.setItem('userPhone', phone);
        showToast('Profile updated successfully!', 'success');
      } else {
        showToast('Error: ' + data.error, 'error');
      }
    } catch (err) {
      showToast('Failed to connect to server', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm("Are you sure you want to remove your phone and preferences from the database?")) return;
    
    setLoading(true);
    const userId = localStorage.getItem('userId');
    
    try {
      const response = await fetch('http://localhost:5000/api/user/preference', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          phone: '',
          defaultContentTypes: []
        }),
      });

      if (response.ok) {
        setPhone('');
        setSelectedPref('hybrid');
        localStorage.setItem('userPhone', '');
        showToast('Details removed from database', 'success');
      }
    } catch (err) {
      showToast('Failed to reset details', 'error');
    } finally {
      setLoading(false);
    }
  };
   
  if (fetching) {
    return (
      <div className="profile-loading">
        <span className="material-symbols-outlined rotating">progress_activity</span>
        <p>Syncing your sanctuary...</p>
      </div>
    );
  }

  return (
    <div className="profile-grid font-body">
      {/* Left Column: Profile Summary & Identity */}
      <section className="profile-left-col">
        <div className="profile-identity-card">
          <div className="avatar-wrapper group">
            <div className="avatar-ring empty-avatar">
              <span className="material-symbols-outlined avatar-placeholder">person</span>
            </div>
            <button className="edit-avatar-btn">
              <span className="material-symbols-outlined icon-sm">edit</span>
            </button>
          </div>
          
          <h1 className="profile-name">{userName}</h1>
          <p className="profile-role">New Learner</p>
          
          <div className="stats-grid">
            <div className="stat-box">
              <span className="stat-label">Rank</span>
              <span className="stat-value text-primary">—</span>
            </div>
            <div className="stat-box">
              <span className="stat-label">Focus Score</span>
              <span className="stat-value text-secondary">—</span>
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Settings & Preferences */}
      <section className="profile-right-col">
        {/* Personal Information */}
        <div className="settings-card">
          <div className="settings-header">
            <div>
              <h2 className="settings-title">Personal Information</h2>
              <p className="settings-subtitle">Update your identity and contact details</p>
            </div>
            <span className="material-symbols-outlined text-surface-variant icon-lg">fingerprint</span>
          </div>
          <div className="form-grid">
            <div className="input-group">
              <label>Full Name</label>
              <input 
                type="text" 
                value={userName} 
                onChange={(e) => setUserName(e.target.value)} 
              />
            </div>
            <div className="input-group">
              <label>Phone Number</label>
              <input 
                type="tel" 
                value={phone} 
                onChange={(e) => setPhone(e.target.value)} 
              />
            </div>
          </div>
        </div>

        {/* Learning Preferences */}
        <div className="preferences-card">
          <div className="settings-header">
            <div>
              <h2 className="settings-title">Learning Content Preferences</h2>
              <p className="settings-subtitle">The engine will adapt its generation based on your style</p>
            </div>
            <span className="material-symbols-outlined text-primary-20 icon-lg">psychology</span>
          </div>
          
          <div className="bento-preferences">
            {/* Option 1 - Hands-on */}
            <div 
              className={`pref-option bento-col-2 ${selectedPref === 'hands_on' ? 'active-pref' : 'outline-pref'}`}
              onClick={() => setSelectedPref('hands_on')}
            >
              <div className="pref-content">
                <div className="pref-icons">
                  <span className="material-symbols-outlined icon-md">construction</span>
                  <span className="material-symbols-outlined icon-sm">check_circle</span>
                </div>
                <h4 className="pref-title">Hands-on Video</h4>
                <p className="pref-desc">Prioritizes step-by-step coding walk-throughs and practical demonstrations.</p>
              </div>
            </div>

            {/* Option 2 - Theoretical */}
            <div 
              className={`pref-option ${selectedPref === 'theoretical' ? 'active-pref' : 'outline-pref'}`}
              onClick={() => setSelectedPref('theoretical')}
            >
              <div className="pref-content">
                <div className="pref-icons">
                  <span className="material-symbols-outlined icon-md text-secondary">school</span>
                </div>
                <h4 className="pref-title">Theoretical Video</h4>
                <p className="pref-desc">Focuses on conceptual lectures and whiteboard deep-dives.</p>
              </div>
            </div>

            {/* Option 3 - Visual */}
            <div 
              className={`pref-option ${selectedPref === 'visual' ? 'active-pref' : 'outline-pref'}`}
              onClick={() => setSelectedPref('visual')}
            >
              <div className="pref-content">
                <div className="pref-icons">
                  <span className="material-symbols-outlined icon-md text-tertiary">visibility</span>
                </div>
                <h4 className="pref-title">Visual Video</h4>
                <p className="pref-desc">Prioritizes animations, diagrams, and visual metaphors.</p>
              </div>
            </div>

            {/* Option 4 - Hybrid */}
            <div 
              className={`pref-option bento-col-2 ${selectedPref === 'hybrid' ? 'active-pref' : 'outline-pref'}`}
              onClick={() => setSelectedPref('hybrid')}
            >
              <div className="pref-content flex-row-pref">
                 <div className="pref-left-group">
                   <span className="material-symbols-outlined icon-md text-primary">neurology</span>
                   <div>
                     <h4 className="pref-title mb-0">Adaptive Hybrid</h4>
                     <p className="pref-desc">Let the engine decide the balance based on your data</p>
                   </div>
                 </div>
                 <span className="material-symbols-outlined icon-sm text-outline">repeat</span>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="action-bar">
            <div className="last-updated">
              <span className="material-symbols-outlined text-secondary icon-sm">history</span>
              <span>Last updated: 14 hours ago</span>
            </div>
            <div className="action-buttons">
              <button className="btn-discard" onClick={handleReset} disabled={loading}>Discard</button>
              <button className="btn-save" onClick={handleSave} disabled={loading}>
                {loading ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
