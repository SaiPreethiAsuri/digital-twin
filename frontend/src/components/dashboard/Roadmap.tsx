import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import StudyBuddy from './StudyBuddy';
import './Roadmap.css';

export const Roadmap: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [roadmap, setRoadmap] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activeTopicIdx, setActiveTopicIdx] = useState(0);
  const [selectedContentIdx, setSelectedContentIdx] = useState(0);
  const [showPivotToast, setShowPivotToast] = useState(false);


  const roadmapId = new URLSearchParams(location.search).get('id');
  const userId = localStorage.getItem('userId');

  const fetchRoadmap = async (isSim = false, forceEffectiveId: string | null = null) => {
    if (!userId) return;
    const effectiveId = roadmapId || 'latest';
    try {
      const response = await fetch(`http://localhost:5000/api/roadmap/${effectiveId}/learning-data?userId=${userId}`);
      const data = await response.json();
      if (response.ok) {
        setRoadmap(data);

        // Success Reveal Logic: If this was a simulation success, stay on the topic for a moment
        if (isSim) {
             // We don't change the active indices yet, just let the state update so the tickmark shows
             console.log("[Roadmap] Simulation sync detected. Revealing tickmark...");
             
             setTimeout(() => {
                const incompleteStepIdx = data.steps.findIndex((s: any) => s.status !== 'COMPLETED');
                const nextStepIdx = incompleteStepIdx !== -1 ? incompleteStepIdx : 0;
                setActiveStepIdx(nextStepIdx);

                 const stepTopics = data.steps[nextStepIdx]?.topics || [];
                 const firstIncompleteTopic = stepTopics.findIndex((t: any) => t.progress?.status !== 'COMPLETED');
                 const newTopicIdx = firstIncompleteTopic !== -1 ? firstIncompleteTopic : 0;
                 setActiveTopicIdx(newTopicIdx);

                 // 🍞 PIVOT TOASTER DETECTION
                 const currentTopicProgress = stepTopics[newTopicIdx]?.progress;
                 if (currentTopicProgress?.lastAttemptResult === 'FAILED' || currentTopicProgress?.lastAttemptResult === 'STRENGTHENING') {
                     setShowPivotToast(true);
                     setTimeout(() => setShowPivotToast(false), 6000);
                 }

                 // 🚀 FORCE HIGHLIGHT SYNC (PIVOT HOOK)
                 if (forceEffectiveId) {
                    const topicContents = stepTopics[newTopicIdx]?.contents || [];
                    const foundIdx = topicContents.findIndex((c: any) => c.contentId === forceEffectiveId);
                    if (foundIdx !== -1) {
                         console.log(`[Roadmap] 🎯 FORCING HIGHLIGHT JUMP to index: ${foundIdx}`);
                         setSelectedContentIdx(foundIdx);
                    }
                 }
              }, 1200); // 🏆 Success Reveal Pause
        } else {
            const incompleteStepIdx = data.steps.findIndex((s: any) => s.status !== 'COMPLETED');
            const nextStepIdx = incompleteStepIdx !== -1 ? incompleteStepIdx : 0;
            setActiveStepIdx(nextStepIdx);

            const stepTopics = data.steps[nextStepIdx]?.topics || [];
            const firstIncompleteTopic = stepTopics.findIndex((t: any) => t.progress?.status !== 'COMPLETED');
            setActiveTopicIdx(firstIncompleteTopic !== -1 ? firstIncompleteTopic : 0);
        }
      }
    } catch (err) {
      console.error('Failed to fetch roadmap details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoadmap();
    
    // Listen for simulation triggers from the Engine Tuner
    const handleRefresh = (e: any) => {
        const simData = e.detail;
        console.log("[Roadmap] Simulation signal received:", simData);
        fetchRoadmap(true, simData?.nextEffectiveId);
    };
    window.addEventListener('REFRESH_ROADMAP', handleRefresh);
    return () => window.removeEventListener('REFRESH_ROADMAP', handleRefresh);
  }, [roadmapId, userId]);

  // 📡 Context Broadcaster: Lock the simulation target to the current topic
  useEffect(() => {
    if (activeStepIdx !== undefined && roadmap?.steps[activeStepIdx]) {
      const step = roadmap.steps[activeStepIdx];
      const topic = step.topics[activeTopicIdx];
      if (topic) {
        window.dispatchEvent(new CustomEvent('SET_SIM_TARGET', {
          detail: {
            stepId: step.stepId,
            topicId: topic.topicId,
            topicTitle: topic.topicTitle
          }
        }));
      }
    }
  }, [activeStepIdx, activeTopicIdx, roadmap]);



  useEffect(() => {
    setSelectedContentIdx(0);
  }, [activeStepIdx, activeTopicIdx]);


  useEffect(() => {
    if (activeStepIdx !== undefined && roadmap?.steps[activeStepIdx]) {
      const step = roadmap.steps[activeStepIdx];
      const topic = step.topics[activeTopicIdx];
      if (topic?.contents) {
        // 🧪 PRECEDENCE: 1. Pivot (Refined Strategy) | 2. AI Recommended (Effective) | 3. Index 0
        let targetIdx = topic.contents.findIndex((c: any) => c.pathLabel === "Refined Strategy");
        
        if (targetIdx === -1) {
            targetIdx = topic.contents.findIndex((c: any) => c.isEffective);
        }
        
        if (targetIdx === -1) {
            targetIdx = topic.contents.findIndex((c: any) => c.pathType === 'AI_RECOMMENDED');
        }
        
        console.log(`[Roadmap] Auto-selecting content for topic: ${topic.topicId} | Target Index: ${targetIdx}`);
        setSelectedContentIdx(targetIdx !== -1 ? targetIdx : 0);
      }
    }
  }, [activeTopicIdx, roadmap]);

  if (loading) return <div className="analytics-loading">Synchronizing your sanctuary...</div>;
  if (!roadmap) return <div className="analytics-loading">Roadmap not found.</div>;

  const currentStep = roadmap.steps[activeStepIdx];
  const currentTopic = currentStep?.topics[activeTopicIdx];
  const selectedContent = currentTopic?.contents[selectedContentIdx];
  const completedCount = roadmap.steps.filter((s:any)=>s.status==='COMPLETED').length;
  const progressPercent = Math.round((completedCount / roadmap.steps.length) * 100);

  const advanceToNextTopic = () => {
    if (currentStep && activeTopicIdx < currentStep.topics.length - 1) {
      setActiveTopicIdx(activeTopicIdx + 1);
    } else if (activeStepIdx < roadmap.steps.length - 1) {
      setActiveStepIdx(activeStepIdx + 1);
    }
  };

  const handleCompleteStep = async () => {
     if (!userId || !roadmapId || !currentTopic) return;
     try {
         const response = await fetch('http://localhost:5000/api/user/progress', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({
                userId,
                roadmapId,
                topicId: currentTopic.topicId,
                contentId: selectedContent?.contentId,
                contentType: selectedContent?.contentType || "video",
                status: 'COMPLETED',
                quizScore: 1.0, 
                durationSeconds: 600,
                completionPercent: 100
             })
         });
         if (response.ok) {
            fetchRoadmap(); 
            advanceToNextTopic();
         }
     } catch (err) {
         console.error("Completion failed:", err);
     }
  };

  return (
    <div className="roadmap-container font-body">
      <div className="roadmap-layout">
        
        {/* LEFT SIDEBAR */}
        <aside className="roadmap-sidebar-nav">
          <div className="sidebar-card">
            <h2 className="sidebar-section-title">Path Roadmap</h2>
            <div className="steps-vertical-list">
              {roadmap.steps.map((step: any, idx: number) => {
                const isCompleted = step.status === 'COMPLETED';
                const isActive = idx === activeStepIdx;
                const isLocked = step.status === 'LOCKED';
                
                return (
                  <div key={step.stepId} className="step-nav-group">
                      <div className={`step-nav-item ${isActive ? 'active' : ''} ${isLocked ? 'locked' : ''}`} onClick={() => !isLocked && setActiveStepIdx(idx)}>
                        <div className="step-nav-marker">
                           <div className={`step-nav-circle ${isCompleted ? 'done' : isActive ? 'current' : 'todo'}`}>
                              {isCompleted ? <span className="material-symbols-outlined">check</span> : (idx + 1).toString().padStart(2, '0')}
                           </div>
                           {idx < roadmap.steps.length - 1 && <div className="step-nav-line"></div>}
                        </div>
                        <div className="step-nav-info">
                          <h4 className="step-nav-title">{step.title || step.topics?.[0]?.topicTitle}</h4>
                          <p className="step-nav-status">
                             {isCompleted ? 'Completed' : isActive ? 'Active Module' : isLocked ? `Locked` : 'Ready'}
                          </p>
                        </div>
                      </div>
                      {/* SUB-TOPICS LIST - Always show if active to track progression */}
                      {isActive && step.topics?.length > 0 && (

                                  <div className="sub-topic-selector">
                                      {step.topics.map((t: any, tidx: number) => {
                                          const isTopicDone = t.progress?.status === 'COMPLETED';
                                          const isStrengthening = t.progress?.lastAttemptResult === 'STRENGTHENING';

                                          return (
                                              <div 
                                                  key={t.topicId} 
                                                  className={`sub-topic-item ${activeTopicIdx === tidx ? 'selected' : ''} ${isTopicDone ? 'completed' : ''} ${isStrengthening ? 'strengthening' : ''}`}
                                                  onClick={() => setActiveTopicIdx(tidx)}
                                              >
                                                  {isTopicDone ? (
                                                      <span className="material-symbols-outlined topic-done-icon">check_circle</span>
                                                  ) : isStrengthening ? (
                                                       <span className="material-symbols-outlined topic-done-icon text-secondary animate-pulse">school</span>
                                                  ) : (
                                                      <span className="dot"></span>
                                                  )}
                                                  <div className="topic-meta-col">
                                                     <span className="topic-name-txt">{t.topicTitle}</span>
                                                     {isStrengthening && <span className="strengthening-label">Solidifying Mastery...</span>}
                                                  </div>
                                              </div>
                                          );
                                      })}
                                  </div>

                      )}
                  </div>
                );
              })}
            </div>
          </div>

          <StudyBuddy
            userId={userId || ""}
            roadmapId={roadmapId || ""}
            topicId={currentTopic?.topicId}
            topicTitle={currentTopic?.topicTitle || ""}
            contentType={selectedContent?.contentType || "video"}
            onComplete={() => { fetchRoadmap(); advanceToNextTopic(); }}
            onClose={() => {}}
            isInline={true}
          />
        </aside>

        {/* MAIN CONTENT AREA */}
        <main className="roadmap-workspace">
           {showPivotToast && (
             <div className="strategic-pivot-toaster animate-slide-down">
                <div className="toaster-content">
                   <span className="material-symbols-outlined">psychology</span>
                   <div className="toaster-text">
                      <strong>Let's try a fresh perspective</strong>
                      <p>{roadmap.steps[activeStepIdx]?.topics[activeTopicIdx]?.progress?.adaptiveStrategyReason || "We've refined your path based on what's working best for you."}</p>
                   </div>
                </div>
                <button className="toaster-close" onClick={() => setShowPivotToast(false)}>&times;</button>
             </div>
           )}


           <header className="workspace-header">

              <span className="badge-journey">Current Journey</span>
              <div className="header-main-row">
                 <h1 className="workspace-roadmap-title">{roadmap.title}</h1>
                 <div className="header-progress-box">
                    <div className="progress-bar-container">
                       <div className="progress-bar-fill-accent" style={{ width: `${progressPercent}%` }}></div>
                    </div>
                    <span className="progress-percent-label">{progressPercent}% Done</span>
                 </div>
              </div>
              <p className="workspace-roadmap-desc">You're making great progress, keep it up! Only {roadmap.steps.length - completedCount} modules left until completion.</p>
           </header>

           <section className="learning-path-options">
              <h3 className="section-subtitle">Choose Your Learning Path</h3>
              <div className="path-cards-grid">
                 {currentTopic?.contents.map((c: any, i: number) => {
                    const isRecommended = c.pathType === 'AI_RECOMMENDED';
                    const isUserPref = c.pathType === 'USER_PREFERRED' || (i === 0 && !c.pathType);
                    
                    return (
                        <div key={i} className={`path-select-card ${selectedContentIdx === i ? 'active' : ''}`} onClick={() => setSelectedContentIdx(i)}>
                           <div className={`path-icon-box ${isRecommended ? 'bg-rec' : isUserPref ? 'bg-pref' : 'bg-opt'}`}>
                              <span className="material-symbols-outlined">
                                 {isRecommended ? 'auto_awesome' : isUserPref ? 'person' : 'info'}
                              </span>
                           </div>
                           <div className="path-text">
                               <div className="path-header-row">
                                   <h4>{c.pathLabel || (isRecommended ? 'AI Recommended' : isUserPref ? 'User Preferred' : 'Optional Context')}</h4>
                                   <span className="path-style-tag">{c.contentType?.replace("_", " ")}</span>
                               </div>
                               <p>{c.pathDesc || (isRecommended ? 'Optimized strategy for you' : 'Based on your style preference')}</p>
                           </div>
                        </div>
                    );
                 })}
              </div>
           </section>

           <section className="content-viewer-section">
              <div className="content-viewer-header">
                 <h3 className="section-subtitle">{(selectedContent?.contentType || 'video').toUpperCase()} Module</h3>
                 <span className="content-meta">{selectedContent?.durationSeconds ? `${Math.floor(selectedContent.durationSeconds/60)}:${(selectedContent.durationSeconds%60).toString().padStart(2,'0')}` : '15:00'} Duration</span>
              </div>
              
               <div className="main-content-card glass-card">
                  {selectedContent?.contentType === 'article' ? (
                     <div className="article-reader-view animate-fade-in">
                        <div className="article-decoration">
                           <span className="material-symbols-outlined">description</span>
                           <span className="text-sm opacity-50">Technical Reading</span>
                        </div>
                        <h2 className="article-view-title">{selectedContent.title}</h2>
                        <p className="article-view-snippet">
                           {selectedContent.snippet || "Explore this comprehensive technical guide to deepen your understanding of the topic."}
                        </p>
                        <div className="article-actions">
                           <a href={selectedContent.contentLink} target="_blank" rel="noopener noreferrer" className="btn-article-launch">
                              Read Full Documentation
                              <span className="material-symbols-outlined ml-2">open_in_new</span>
                           </a>
                        </div>
                     </div>
                  ) : selectedContent?.contentLink ? (
                    <div className="video-viewport">
                      <iframe 
                        src={`https://www.youtube.com/embed/${(() => {
                           const url = selectedContent.contentLink;
                           if (!url) return "";
                           const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
                           const match = url.match(regExp);
                           const videoId = (match && match[2].length === 11) ? match[2] : null;
                           return videoId || url.split('/').pop()?.split('v=')?.[1] || "ad79nYk2kEg";
                         })()}`} 
                        frameBorder="0" 
                        allowFullScreen 
                        title="Content"
                      ></iframe>
                    </div>
                  ) : (
                    <div className="no-content-placeholder">
                       <span className="material-symbols-outlined icon-xl">article</span>
                       <p>Select a learning path above to begin.</p>
                    </div>
                  )}
               </div>
           </section>

            <footer className="workspace-action-footer">
               {progressPercent === 100 ? (
                 <div className="congratulations-banner animate-bounce-subtle">
                   <div className="victory-icon">🏆</div>
                   <div className="victory-text">
                     <h3>Roadmap Completed!</h3>
                     <p>You've mastered all topics in this journey. Your Digital Twin has grown significantly.</p>
                   </div>
                 </div>
               ) : (
                 <>
                   <div className="footer-status-msg">
                      <div className="status-dot"></div>
                      <span>Ready to move forward? Ensure you've reviewed all materials.</span>
                   </div>
                   <button className="btn-complete-step" onClick={handleCompleteStep}>
                      {activeStepIdx === roadmap.steps.length - 1 ? 'Finalize Journey & Master' : 'Complete Step & Unlock Next'} 
                      <span className="material-symbols-outlined ml-2">
                        {activeStepIdx === roadmap.steps.length - 1 ? 'verified' : 'lock'}
                      </span>
                   </button>
                 </>
               )}
            </footer>

        </main>
      </div>
    </div>
  );
};
