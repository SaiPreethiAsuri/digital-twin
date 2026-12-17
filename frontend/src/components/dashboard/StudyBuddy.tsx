import React, { useState, useEffect, useRef } from 'react';
import { useToast } from '../../context/ToastContext';
import './StudyBuddy.css';

interface Message {
  role: 'buddy' | 'user';
  content: string;
}

interface StudyBuddyProps {
  userId: string;
  roadmapId: string;
  topicId: string;
  topicTitle: string;
  contentType: string;
  contentId?: string | null;
  onComplete: (success: boolean) => void;
  onClose: () => void;
  isInline?: boolean;
}

const StudyBuddy: React.FC<StudyBuddyProps> = ({
  userId,
  roadmapId,
  topicId,
  topicTitle,
  contentType,
  contentId = null,
  onComplete,
  onClose,
  isInline = false
}) => {
  const [step, setStep] = useState<'GREETING' | 'LOADING' | 'CHAT' | 'EVALUATING' | 'RESULT'>('GREETING');
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [question, setQuestion] = useState('');
  const [scenarioContext, setScenarioContext] = useState('');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<any>(null);
  const { showToast } = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (topicTitle) {
      setStep('GREETING');
      setQuestion('');
      setScenarioContext('');
      setActiveVideoId(null);
      setEvaluation(null);
      setMessages([
        { role: 'buddy', content: `Welcome to ${topicTitle}! I'm your TwinMind Buddy. Once you're finished with the material, let's do a quick challenge!` }
      ]);
    }
  }, [topicId, topicTitle]);

  useEffect(() => {
    if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const startSession = async () => {
    setStep('LOADING');
    try {
      const response = await fetch('http://localhost:5000/api/study-buddy/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, roadmapId, topicId, contentType, contentId }),
      });
      const data = await response.json();
      if (response.ok) {
        setQuestion(data.question);
        setScenarioContext(typeof data.context === 'string' ? data.context : JSON.stringify(data.context || ''));
        setActiveVideoId(data.videoId || null);
        setMessages([
            { role: 'buddy', content: data.context || "Ready to test your knowledge?" },
            { role: 'buddy', content: data.question }
        ]);
        setStep('CHAT');
      } else {
        showToast("Failed to reach Study Buddy.", 'error');
        onClose();
      }
    } catch (err) {
      console.error(err);
      onClose();
    }
  };

  const handlePivot = async (targetType: string) => {
    try {
      const response = await fetch('http://localhost:5000/api/user/pivot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, roadmapId, topicId, targetType }),
      });
      const data = await response.json();
      if (response.ok) {
        showToast(`Success! We've updated your roadmap with a ${targetType} approach for this topic.`, 'success');
        onComplete(false); // Refresh roadmap but don't mark as passed
        onClose();
      } else {
        showToast(data.error || "No alternative found for this style yet.", 'error');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSendMessage = async () => {
    if (!inputText.trim()) return;
    
    const userMsg = inputText.trim();
    setInputText('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);

    try {
      const response = await fetch('http://localhost:5000/api/study-buddy/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          roadmapId,
          topicId,
          question,
          context: scenarioContext,
          contentId,
          videoId: activeVideoId,
          userMessage: userMsg,
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setMessages(prev => [...prev, { role: 'buddy', content: data.message }]);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const submitForEvaluation = async () => {
    // 1. Try to get the last message sent by user
    let responseText = [...messages].reverse().find(m => m.role === 'user')?.content || "";
    
    // 2. If no sent message, or if there's text in the input box, prioritize the input box
    if (inputText.trim()) {
      responseText = inputText.trim();
    }

    if (!responseText) {
      showToast("Please provide your answer in the chat box first!", 'info');
      return;
    }

    setStep('EVALUATING');
    
    try {
      const response = await fetch('http://localhost:5000/api/study-buddy/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          roadmapId,
          topicId,
          question,
          context: scenarioContext,
          contentId,
          videoId: activeVideoId,
          userResponse: responseText 
        }),
      });
      const data = await response.json();
      if (response.ok) {
        setEvaluation(data);
        setStep('RESULT');
      }
    } catch (err) {
      console.error(err);
      setStep('CHAT');
    }
  };

  const renderContent = (content: any) => {
    if (typeof content === 'string') return content;
    if (typeof content === 'object' && content !== null) {
      return (
        <div className="structured-scenario">
          {Object.entries(content).map(([k, v]) => (
            <div key={k} className="scenario-item">
              <span className="scenario-label text-primary">{k.replace(/_/g, ' ').toUpperCase()}</span>
              <p className="scenario-value m-0">{String(v)}</p>
            </div>
          ))}
        </div>
      );
    }
    return String(content);
  };

  return (
    <div className={isInline ? "study-buddy-inline" : "study-buddy-overlay"}>
      <div className={`study-buddy-modal glass-card animate-slide-up ${isInline ? 'inline-mode' : ''}`}>
        <header className="buddy-header">
          <div className="buddy-info">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined buddy-icon">smart_toy</span>
              <div>
                <div className="flex items-center gap-2">
                  <h3>AI Study Buddy</h3>
                  {step === 'CHAT' && <span className="challenge-badge">Challenge Mode Active</span>}
                </div>
                <p className="m-0 opacity-70">{topicTitle}</p>
              </div>
            </div>
          </div>
          {!isInline && (
            <button className="btn-close" onClick={onClose}>
              <span className="material-symbols-outlined">close</span>
            </button>
          )}
        </header>

        <main className="buddy-content">
          {step === 'GREETING' && (
            <div className="buddy-welcome">
                <div className="messages-list">
                    {messages.map((m, i) => (
                      <div key={i} className={`message-bubble ${m.role}`}>
                        <div className="bubble-content">{renderContent(m.content)}</div>
                      </div>
                    ))}
                </div>
                <button className="btn-start-challenge mt-2" onClick={startSession}>
                    Verify My Knowledge <span className="material-symbols-outlined ml-2">rocket_launch</span>
                </button>
            </div>
          )}

          {step === 'LOADING' && (
            <div className="buddy-loading">
              <span className="material-symbols-outlined rotating">cognition</span>
              <p>Thinking...</p>
            </div>
          )}

          {step === 'CHAT' && (
            <div className="chat-container">
              <div className="messages-list" ref={scrollRef}>
                {messages.map((m, i) => (
                  <div key={i} className={`message-bubble ${m.role}`}>
                    <div className="bubble-content">{renderContent(m.content)}</div>
                  </div>
                ))}
              </div>
              
              <div className="chat-input-area">
                <div className="input-row">
                    <input 
                        type="text" 
                        placeholder="Chat with Buddy or type your answer..." 
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                    />
                    <button className="btn-icon" onClick={handleSendMessage} title="Send Message">
                        <span className="material-symbols-outlined">send</span>
                    </button>
                </div>
                <button className="btn-evaluate" onClick={submitForEvaluation}>
                    <span className="material-symbols-outlined">verified</span> Grade My Answer
                </button>
              </div>
            </div>
          )}

          {step === 'EVALUATING' && (
            <div className="buddy-loading">
              <span className="material-symbols-outlined rotating">vital_signs</span>
              <p>Evaluating...</p>
            </div>
          )}

          {step === 'RESULT' && evaluation && (
            <div className="result-view">
              <div className="result-status-row">
                 <div className={`score-badge ${evaluation.score >= 0.7 ? 'success' : 'retry'}`}>
                   {Math.round(evaluation.score * 100)}% Mastery
                 </div>
                 <div className={`status-pill-small ${evaluation.status === 'CLARITY' ? 'clarity' : 'confusion'}`}>
                    {evaluation.status}
                 </div>
              </div>
              
              <div className="feedback-section">
                <h4>Analysis</h4>
                <p>{evaluation.feedback}</p>
              </div>

              {evaluation.score < 0.7 && (
                <div className="pivot-section animate-fade-in">
                  <div className="pivot-header">
                    <span className="material-symbols-outlined">psychology_alt</span>
                    <h5>New Approach Required?</h5>
                  </div>
                  <p className="pivot-subtitle">If this approach wasn't clear, try a different style:</p>
                  <div className="pivot-buttons">
                    <button className="pivot-btn" onClick={() => handlePivot('visual')}>
                      <span className="material-symbols-outlined text-xs">movie</span> Visual
                    </button>
                    <button className="pivot-btn" onClick={() => handlePivot('conceptual')}>
                      <span className="material-symbols-outlined text-xs">auto_stories</span> Conceptual
                    </button>
                    <button className="pivot-btn" onClick={() => handlePivot('hands_on')}>
                      <span className="material-symbols-outlined text-xs">terminal</span> Hands-On
                    </button>
                  </div>
                </div>
              )}

              <div className="action-row">
                {evaluation.score >= 0.7 ? (
                    <button className="btn-primary-gradient w-full" onClick={() => { onComplete(true); onClose(); }}>
                        Next Module
                    </button>
                ) : (
                    <button className="btn-outline w-full" onClick={() => setStep('CHAT')}>
                        Keep Discussing
                    </button>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default StudyBuddy;
