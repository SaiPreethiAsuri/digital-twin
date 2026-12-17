import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import './CreateRoadmap.css';

export const CreateRoadmap: React.FC = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const { showToast } = useToast();

  const handleGenerate = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setPreview(null);
    const startTime = Date.now();

    // Push start event to GTM Data Layer
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'roadmap_generation_started',
      query: query.trim()
    });

    try {
      const response = await fetch('http://localhost:5000/api/roadmap/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: query }),
      });
      const data = await response.json();
      if (response.ok) {
        setPreview(data);
        const durationSeconds = Number(((Date.now() - startTime) / 1000).toFixed(2));
        
        // Push completion event to GTM Data Layer with generation duration
        window.dataLayer.push({
          event: 'roadmap_generation_completed',
          query: query.trim(),
          duration_seconds: durationSeconds,
          milestone_count: data.steps?.length || 0
        });
      } else {
        showToast(data.error || 'Failed to generate roadmap', 'error');
      }
    } catch (err) {
      console.error('Generation failed:', err);
    } finally {
      setLoading(false);
    }
  };


  const handleConfirm = async () => {
    if (!preview) return;
    setEnrolling(true);
    const userId = localStorage.getItem('userId');
    try {
      const response = await fetch('http://localhost:5000/api/roadmap/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, roadmapPreview: preview }),
      });
      const data = await response.json();
      if (response.ok) {
        showToast('Enrolled successfully!', 'success');
        navigate(`/dashboard/roadmap?id=${data.roadmapId}`);
      } else {
        showToast(data.error || 'Failed to enroll', 'error');
      }
    } catch (err) {
      console.error('Enrollment failed:', err);
    } finally {
      setEnrolling(false);
    }
  };
  return (
    <div className="create-roadmap-container font-body">
      {/* Hero Section */}
      <section className="create-hero">
        <h1 className="hero-title">
          Architect Your <span className="text-primary">New Journey</span>
        </h1>
        <p className="hero-subtitle">
          Define your destination. TwinMind's cognitive engine will structure the most efficient path to mastery based on your current knowledge.
        </p>
        
        <div className="search-wrapper group">
          <div className="search-glow"></div>
          <div className="search-bar">
            <div className="search-input-area">
              <span className="material-symbols-outlined text-primary search-icon">architecture</span>
              <input 
                type="text" 
                className="search-input" 
                placeholder="What do you want to master today? (e.g., Python for Data Science)"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
              />
            </div>
            <button className="generate-btn" onClick={handleGenerate} disabled={loading || !query.trim()}>
              <span>{loading ? 'Synthesizing...' : 'Generate Roadmap'}</span>
              <span className="material-symbols-outlined">{loading ? 'sync' : 'auto_awesome'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Preview Section */}
      {preview && (
        <section className="preview-section">
          <div className="preview-header">
            <div className="preview-title-group">
              <span className="preview-badge">Preview State</span>
              <h2 className="preview-title">{preview.title}</h2>
            </div>
          </div>

          <div className="roadmap-steps-container">
            {/* The technical journey path */}
            <div className="roadmap-journey-path"></div>
            
            {preview.steps.map((step: any, idx: number) => (
              <div key={idx} className={`roadmap-step-wrapper ${idx % 2 === 0 ? 'stagger-left' : 'stagger-right'}`}>
                {/* Connector Node */}
                <div className="milestone-node">
                  <div className="node-pulse"></div>
                  <span className="milestone-number">{step.stepOrder}</span>
                </div>

                <div className="step-card glass-card animate-fade-in" style={{ animationDelay: `${idx * 0.15}s` }}>
                  <div className="step-card-header">
                    <span className="step-meta-badge">Milestone {idx + 1}</span>
                    <h3 className="step-card-title">{step.title || (step.topics && step.topics[0]?.title) || `Step ${idx + 1}`}</h3>
                  </div>

                  <div className="step-topics-list">
                    {step.topics && step.topics.map((topic: any, tIdx: number) => (
                      <div key={tIdx} className="topic-sub-node">
                        <span className="material-symbols-outlined topic-icon">
                          {tIdx === 0 ? 'rocket_launch' : tIdx === step.topics.length -1 ? 'star' : 'adjust'}
                        </span>
                        <span className="topic-name">{topic.title}</span>
                      </div>
                    ))}
                  </div>

                  <div className="step-footer">
                    <div className="step-stat">
                      <span className="material-symbols-outlined">timer</span>
                      <span>~{step.topics?.length * 20} mins</span>
                    </div>
                    <div className="step-stat">
                      <span className="material-symbols-outlined">psychology</span>
                      <span>{idx < 2 ? 'CORE' : 'ADVANCED'}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>


          <div className="final-cta-wrapper">
            <div className="final-cta-box glass-card">
              <div className="cta-text">
                <h3 className="cta-title">Ready to initiate this path?</h3>
                <p className="cta-description">
                  {enrolling ? 'Synchronizing with your sanctuary...' : `Enrolling will create ${preview.steps.length} learning milestones for you.`}
                </p>
              </div>
              <button 
                className="cta-confirm-btn" 
                onClick={handleConfirm}
                disabled={enrolling}
              >
                {enrolling ? 'Initiating...' : 'Confirm & Start Learning'}
              </button>
            </div>
          </div>
        </section>
      )}

      {!preview && !loading && (
        <div className="preview-placeholder">
          <span className="material-symbols-outlined icon-display">stream</span>
          <p>The cognitive engine is idle. Type your destination above to architect a new path.</p>
        </div>
      )}
    </div>
  );
};
