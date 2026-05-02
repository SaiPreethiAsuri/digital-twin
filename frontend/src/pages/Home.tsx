import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import './Home.css';

export const Home: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="home-page-wrapper">
      {/* Top Navbar */}
      <nav className="top-nav">
        <div className="nav-container safe-zone-px">
          <div className="nav-logo">TwinMind</div>
          <div className="nav-actions">
            <button className="nav-login-btn" onClick={() => navigate('/auth')}>Login</button>
            <Button onClick={() => navigate('/auth')}>Sign Up</Button>
          </div>
        </div>
      </nav>

      <main className="main-content">
        {/* Hero Section */}
        <section className="hero-section safe-zone-px">
          <div className="hero-container">
            <div className="hero-text-content">
              <span className="hero-badge">A SMARTER WAY TO LEARN</span>
              <h1 className="hero-headline">
                Master Your Path, <br/>
                <span className="hero-gradient-text">Don't Just Finish It.</span>
              </h1>
              <p className="hero-subtitle">
                We make studying simpler by matching your natural pace. Stop feeling overwhelmed and start feeling confident with a path that's built just for you.
              </p>
              <div className="hero-buttons">
                <Button onClick={() => navigate('/auth')} style={{ padding: '1rem 2.5rem', fontSize: '1.125rem', boxShadow: '0 10px 15px -3px rgba(79, 70, 229, 0.2)'}}>
                  Get Started for Free
                </Button>

                <button className="hero-btn-outline" onClick={() => navigate('/dashboard')}>
                  See How It Works
                </button>
              </div>
            </div>
            
            <div className="hero-image-content">
              <div className="hero-image-wrapper">
                <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuCjn8w0ia6TcOCbPGV686emguqUSwTGvFcUaUhKQQbM29OlIvYjA4hXDu7KJynmKlg6DXfBgHpPuqjaHbZL6dSUn6X1RE3GBjREDguFRg9ZhbUltHZ2xLeMwSEuyTm7ykS3Lk85yTzBQuybyO6EXqB8GfuIfs7MmqGtBmGW3_BY7JjHqKZCw8d2NzKupEq6IyT-bnoTZzSbB0HFiYZJzFd0eEeb2WR-hU6PLz2V6mHrebqJRU9evl6jN45ceRoFzb-X2TtV9FTTY6M" alt="Student studying" />
              </div>
              <div className="hero-glow-1"></div>
              <div className="hero-glow-2"></div>
            </div>
          </div>
        </section>

        {/* Benefits Section */}
        <section className="benefits-section safe-zone-px">
          <div className="benefits-container">
            <div className="benefits-text">
              <h2 className="section-title">Why Choose TwinMind?</h2>
              
              <div className="benefits-list">
                <div className="benefit-item">
                  <div className="benefit-icon error-icon bg-error-container">
                    {/* Placeholder icon */}
                    <span style={{color: 'var(--error)'}}>:)</span>
                  </div>
                  <div>
                    <h3 className="benefit-title">No More Feeling Lost</h3>
                    <p className="benefit-desc">We skip the boring stuff and slow down on the hard parts, keeping you motivated and interested every step of the way.</p>
                  </div>
                </div>

                <div className="benefit-item">
                  <div className="benefit-icon primary-icon bg-primary-fixed">
                    {/* Placeholder icon */}
                    <span style={{color: 'var(--primary)'}}>★</span>
                  </div>
                  <div>
                    <h3 className="benefit-title">Study Without the Stress</h3>
                    <p className="benefit-desc">Don't let big topics scare you. We break everything down into easy, bite-sized pieces that fit how you learn best.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="benefits-stats">
              <div className="stat-card">
                <p className="stat-number text-primary">84%</p>
                <p className="stat-label">Better Results</p>
                <p className="stat-desc">Our students remember much more of what they study compared to traditional methods.</p>
              </div>
              <div className="stat-card">
                <p className="stat-number text-secondary">2.5x</p>
                <p className="stat-label">Faster Success</p>
                <p className="stat-desc">Reach your goals faster by focusing only on the things you actually need to practice.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Features / Bento Box */}
        <section className="features-section safe-zone-px">
          <div className="features-header text-center">
            <h2 className="section-title mb-6">Built for Your Success</h2>
            <p className="hero-subtitle">We don't just give you more work; we give you the right tools at the right time to make sure you succeed.</p>
          </div>
          
          <div className="bento-grid">
            <div className="bento-item bento-large bg-gradient-primary">
              <div>
                <span className="bento-icon">📈</span>
                <h3 className="bento-title">Track Your Progress</h3>
                <p className="bento-desc text-on-primary-container">See exactly how much you've grown. Our visual tools show you how your knowledge is expanding every day.</p>
              </div>
            </div>

            <div className="bento-item bg-surface-high">
              <div className="bento-icon-wrapper bg-tertiary-fixed">
                <span className="bento-icon text-tertiary">🧠</span>
              </div>
              <h3 className="bento-title text-on-surface">AI-Driven Support</h3>
              <p className="bento-desc">The app learns from your habits to give you the exact help you need, exactly when you need it.</p>
            </div>

            <div className="bento-item bg-surface-high">
              <div className="bento-icon-wrapper bg-secondary-fixed">
                <span className="bento-icon text-secondary">🧘</span>
              </div>
              <h3 className="bento-title text-on-surface">Your Personal Learning Path</h3>
              <p className="bento-desc">Enjoy a clean, distraction-free space that helps you focus on what really matters: your growth.</p>
            </div>

            <div className="bento-item bento-large bg-lowest relative overflow-hidden flex-center-left">
              <div style={{ position: 'relative', zIndex: 10 }}>
                <h3 className="bento-title text-on-surface">Smart Study Reminders</h3>
                <p className="bento-desc">We know when you're likely to forget something. We'll send a quick review at the perfect time so it sticks forever.</p>
              </div>
              <div className="bento-bg-icon">🔔</div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="cta-section safe-zone-px">
          <div className="cta-container text-center text-on-primary relative overflow-hidden">
             <div className="cta-gradient-overlay"></div>
             <div style={{ position: 'relative', zIndex: 10 }}>
               <h2 className="section-title text-on-primary mb-8">Ready to change how <br/> you learn forever?</h2>
               <p className="hero-subtitle text-on-primary-container mb-12" style={{color: 'var(--on-primary-container)'}}>Join 50,000+ students who have found a better way to master their subjects with TwinMind.</p>
               
               <div className="cta-buttons flex-center">
                 <button className="cta-btn-primary">Start Your Journey Now</button>
                 <button className="cta-btn-outline">Questions? Ask Us Anything</button>
               </div>
             </div>
          </div>
        </section>

      </main>

      <footer className="footer bg-surface-low safe-zone-px">
        <div className="footer-container">
          <div className="footer-brand">
            <span className="footer-logo">TwinMind</span>
            <p className="footer-copyright">© 2024 TwinMind. Designed for easier, more meaningful learning.</p>
          </div>
          <div className="footer-links">
            <a href="#">Help Center</a>
            <a href="#">Privacy</a>
            <a href="#">Terms</a>
            <a href="#">Our Story</a>
          </div>
        </div>
      </footer>
    </div>
  );
};
