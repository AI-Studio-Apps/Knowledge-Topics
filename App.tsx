
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { ArrowRight, ArrowDown, Trash2, RefreshCw, RotateCcw, Volume2, VolumeX, BookOpen, Maximize, Minimize, ExternalLink, HelpCircle, MoreVertical, Settings } from 'lucide-react';
import * as Tone from 'tone';
import { fetchConcepts, fetchExplanation, generateNewSuggestions } from './services/geminiService';
import { AppState, EncyclopediaSession, ConceptExplanation } from './types';

const STORAGE_KEY = 'infinite_encyclopedia_v1';

const INITIAL_SUGGESTIONS = [
  "Baking", "Japanese food", "Time travel", "Physics", "Chemistry", 
  "Biology", "Electronic music", "Jazz", "Synthesizers", "90s indie rock", 
  "Vintage communication tech", "80s trends", "Mycology", "Plants", "Unusual animals", 
  "Sea creatures", "A.I.", "History of coding", "Early computers", "Filmmaking", 
  "Graphic design", "Ceramics", "Astronomy", 
  "Alien life", "The Odyssey", "The Matrix", "Sci-fi", "Philosophy", 
  "Linguistics", "Electronics", "Space exploration", "Psychology", "Game design", 
  "Photography", "Deep sea", "Neuroscience", "Paleontology", "Ancient civilizations", 
  "Greek mythology", "Norse mythology", "Chinese mythology", "Quantum physics", "Birding", "Cyberpunk", 
  "Cryptozoology", "Cheese", "Coffee", "Tea", "Superheros", 
  "New wave", "Spicy food", "Fermentation", "Microorganisms", 
  "Pasta", "Modern classical music", "Unexplained phenomena", "Unusual fads",
  "Woodworking", "Surfing", "Skateboarding", "Sailing", "Vintage fashion", "90s internet", "Shoegaze",
  "Renaissance", "Lord of the rings", "Robotics", "Computer graphics", "History of animation", "Geometry",
  "1800s tech", "70s folk", "Taiwanese food", "Ancient Egypt", "Dim sum", "Retro video games", "Computational biology", "Thai food", "Mythological creatures", "Space acronyms", "Bread", "music gear", "film equipment", "tennis", "creative coding", "3d graphics", "acoustics", "street food", "unusual musical instruments", "90s pop", "K-pop", "music theory", "music of India", "70s tech"
];

const shuffleArray = <T,>(array: T[]): T[] => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

const TRANSITION_DURATION = 400;
const CYCLE_DURATION = 5700;
const MAX_CUMULATIVE_CHARS = 45; 

const Typewriter = ({ text, speed = 12, onComplete }: { text: string, speed?: number, onComplete?: () => void }) => {
  const [displayedText, setDisplayedText] = useState('');
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    setDisplayedText(''); 
    let i = 0;
    const interval = setInterval(() => {
      i++;
      setDisplayedText(text.slice(0, i));
      
      if (i >= text.length) {
        clearInterval(interval);
        onCompleteRef.current?.();
      }
    }, speed);
    
    return () => clearInterval(interval);
  }, [text, speed]);

  return <span>{displayedText}</span>;
};

const ConceptNameTypewriter = ({ text, staggerDelay = 0 }: { text: string, staggerDelay?: number }) => {
  const [typedPart, setTypedPart] = useState('');
  const fullText = formatConcept(text);
  const firstChar = fullText.charAt(0);
  const restOfText = fullText.slice(1);

  useEffect(() => {
    let timeout: any;
    let interval: any;
    
    timeout = setTimeout(() => {
      let i = 0;
      interval = setInterval(() => {
        i++;
        setTypedPart(restOfText.slice(0, i));
        if (i >= restOfText.length) {
          clearInterval(interval);
        }
      }, 30);
    }, staggerDelay);

    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, [restOfText, staggerDelay]);

  return (
    <span className="block">
      <span className="font-bold">{firstChar}</span>
      <span className="font-bold">{typedPart}</span>
    </span>
  );
};

const Ellipses = () => {
  const [count, setCount] = useState(1);
  useEffect(() => {
    const interval = setInterval(() => {
      setCount(prev => (prev % 3) + 1);
    }, 150);
    return () => clearInterval(interval);
  }, []);
  return <span>{'.'.repeat(count)}</span>;
};

const formatConcept = (str: string) => {
  if (!str) return '';
  if (str === str.toUpperCase() || str.includes('.')) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
};

const NavButton = ({ 
  onClick, 
  children, 
  label 
}: { 
  onClick: (e: React.MouseEvent) => void, 
  children: React.ReactNode, 
  label: string 
}) => {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div className="relative">
      <button 
        onClick={onClick} 
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="p-2 text-neutral-500 hover:text-white transition-colors outline-none"
      >
        {children}
      </button>
      {isHovered && (
        <div className="absolute top-full right-0 mt-1 px-3 py-1.5 bg-black border border-neutral-700 text-[10px] text-neutral-300 uppercase tracking-wider whitespace-nowrap z-50 animate-in fade-in zoom-in-95 duration-200 shadow-xl pointer-events-none">
          {label}
        </div>
      )}
    </div>
  );
};

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const sessions = { ...parsed.sessions };
        Object.keys(sessions).forEach(key => {
          sessions[key].isGenerating = false;
          sessions[key].isDefiningTopic = false;
        });
        return {
          currentTopic: parsed.currentTopic || null,
          sessions: sessions,
          historyOrder: parsed.historyOrder || [],
          isLoadingConcepts: false,
          selectedConcept: null,
          isLoadingExplanation: false,
          error: null,
          inputValue: '',
        };
      } catch (e) {
        console.error("Failed to hydrate state:", e);
      }
    }
    return {
      currentTopic: null,
      sessions: {},
      historyOrder: [],
      isLoadingConcepts: false,
      selectedConcept: null,
      isLoadingExplanation: false,
      error: null,
      inputValue: '',
    };
  });

  const [generatedSuggestions, setGeneratedSuggestions] = useState<string[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_generated_suggestions`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  const [focusArea, setFocusArea] = useState<'nav' | 'content'>('nav');
  const [focusIndex, setFocusIndex] = useState(0);

  const allSuggestions = useMemo(() => {
    return shuffleArray([...INITIAL_SUGGESTIONS, ...generatedSuggestions]);
  }, [generatedSuggestions]);

  useEffect(() => {
    const dataToSave = {
      currentTopic: state.currentTopic,
      sessions: state.sessions,
      historyOrder: state.historyOrder,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
  }, [state.sessions, state.historyOrder, state.currentTopic]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY}_generated_suggestions`, JSON.stringify(generatedSuggestions));
  }, [generatedSuggestions]);

  const [priorityQueue, setPriorityQueue] = useState<string[]>([]);
  const [suggestionGroupIndex, setSuggestionGroupIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [clickedSuggestions, setClickedSuggestions] = useState<Set<string>>(new Set());
  const [currentCycleSuggestions, setCurrentCycleSuggestions] = useState<string[]>([]);
  const [lastBatchSize, setLastBatchSize] = useState(3);
  const [tabsCreatedSinceLastBrainstorm, setTabsCreatedSinceLastBrainstorm] = useState(0);
  const [isBackgroundThinking, setIsBackgroundThinking] = useState(false);
  const [topicMenu, setTopicMenu] = useState<{ topic: string; x: number; y: number } | null>(null);
  const [resetMenu, setResetMenu] = useState<{ x: number; y: number } | null>(null);
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [cycleResetToken, setCycleResetToken] = useState(0); 
  const [loadingTick, setLoadingTick] = useState(0);
  
  // Settings Form State
  const [settingsForm, setSettingsForm] = useState({
    geminiKey: '',
    openaiBaseUrl: '',
    openaiKey: '',
    openaiModel: ''
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const sessionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const conceptRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastOpenedMenuTopic = useRef<string | null>(null);
  const isAutoScrolling = useRef(false);

  const synthRef = useRef<Tone.PolySynth | null>(null);
  useEffect(() => {
    synthRef.current = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      volume: -5
    }).toDestination();
    return () => {
      synthRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setLoadingTick(t => t + 1);
    }, 150);
    return () => clearInterval(interval);
  }, []);

  // Check for API key on mount
  useEffect(() => {
    const localGeminiKey = localStorage.getItem('gemini_api_key') || '';
    const localOpenaiBaseUrl = localStorage.getItem('openai_base_url') || '';
    const localOpenaiKey = localStorage.getItem('openai_api_key') || '';
    const localOpenaiModel = localStorage.getItem('openai_model') || '';
    
    setSettingsForm({
      geminiKey: localGeminiKey,
      openaiBaseUrl: localOpenaiBaseUrl,
      openaiKey: localOpenaiKey,
      openaiModel: localOpenaiModel
    });

    // If no key found in local storage AND no env key (in production/local dev without env), prompt user
    const hasEnvKey = !!process.env.API_KEY;
    if (!localGeminiKey && !hasEnvKey && !localOpenaiBaseUrl) {
      setTimeout(() => setIsSettingsOpen(true), 500);
    }
  }, []);

  const handleSaveSettings = () => {
    if (settingsForm.geminiKey) localStorage.setItem('gemini_api_key', settingsForm.geminiKey);
    else localStorage.removeItem('gemini_api_key');

    if (settingsForm.openaiBaseUrl) localStorage.setItem('openai_base_url', settingsForm.openaiBaseUrl);
    else localStorage.removeItem('openai_base_url');

    if (settingsForm.openaiKey) localStorage.setItem('openai_api_key', settingsForm.openaiKey);
    else localStorage.removeItem('openai_api_key');

    if (settingsForm.openaiModel) localStorage.setItem('openai_model', settingsForm.openaiModel);
    else localStorage.removeItem('openai_model');

    setIsSettingsOpen(false);
  };

  const playSound = useCallback((type: 'SEND' | 'SUCCESS') => {
    if (!isSoundEnabled || !synthRef.current) return;
    if (Tone.context.state !== 'running') {
      Tone.start();
    }

    if (type === 'SEND') {
      synthRef.current.set({
        envelope: { attack: 0.005, decay: 0.03, sustain: 0.1, release: 0.1 }
      });
      synthRef.current.triggerAttackRelease("C3", "16n");
    } else {
      synthRef.current.set({
        envelope: { attack: 0.01, decay: 0.03, sustain: 0.1, release: 0.3 }
      });
      synthRef.current.triggerAttackRelease("C5", "16n");
    }
  }, [isSoundEnabled]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    }
  };

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    const mainContainer = scrollContainerRef.current;
    const navContainer = navRef.current;
    if (!mainContainer || !navContainer) return;

    const handleScrollSync = () => {
      if (window.innerWidth >= 768) return; 

      const { scrollLeft, clientWidth } = mainContainer;
      if (clientWidth === 0) return;

      const floatIndex = scrollLeft / clientWidth;
      const index = Math.floor(floatIndex);
      const progress = floatIndex - index;

      const currentTopicKey = state.historyOrder[index];
      const nextTopicKey = state.historyOrder[index + 1];

      const currentTab = tabRefs.current[currentTopicKey];
      const nextTab = nextTopicKey ? tabRefs.current[nextTopicKey] : null;

      if (currentTab) {
        let targetScroll = currentTab.offsetLeft - 24; 
        if (nextTab) {
          const distance = nextTab.offsetLeft - currentTab.offsetLeft;
          targetScroll += distance * progress;
        }
        navContainer.scrollLeft = targetScroll;
      }
    };

    mainContainer.addEventListener('scroll', handleScrollSync, { passive: true });
    return () => mainContainer.removeEventListener('scroll', handleScrollSync);
  }, [state.historyOrder]);

  useEffect(() => {
    if (!scrollContainerRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (window.innerWidth >= 768) return; 

        if (isAutoScrolling.current) return;
        
        const visibleEntry = entries.find(entry => entry.isIntersecting);
        if (visibleEntry) {
          const topicKey = visibleEntry.target.getAttribute('data-topic-key');
          if (topicKey && topicKey !== state.currentTopic) {
            // Hard reset on entry for swiping narrow views
            setState(prev => ({ ...prev, currentTopic: topicKey, selectedConcept: null }));
            setFocusIndex(0);
            setFocusArea('nav');
            visibleEntry.target.scrollTop = 0; // Immediate vertical snap
          }
        }
      },
      {
        root: scrollContainerRef.current,
        threshold: 0.6, 
      }
    );

    const currentRefs = sessionRefs.current;
    Object.values(currentRefs).forEach(ref => {
      if (ref) observer.observe(ref as HTMLDivElement);
    });

    return () => {
      Object.values(currentRefs).forEach(ref => {
        if (ref) observer.unobserve(ref as HTMLDivElement);
      });
    };
  }, [state.historyOrder, state.currentTopic]);

  const handleSwitchTopic = useCallback((topicKey: string) => {
    const isNarrow = window.innerWidth < 768;
    const element = sessionRefs.current[topicKey];

    if (element && isNarrow) {
      // Hard reset for narrow views
      setState(prev => ({ ...prev, currentTopic: topicKey, selectedConcept: null, error: null }));
      setFocusIndex(0);
      setFocusArea('nav');
      element.scrollTop = 0; // Immediate vertical snap

      isAutoScrolling.current = true;
      element.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'start' });
      setTimeout(() => {
        isAutoScrolling.current = false;
      }, 800);
    } else {
      setState(prev => ({ ...prev, currentTopic: topicKey, selectedConcept: null, error: null }));
    }
    setTopicMenu(null); 
  }, [state.currentTopic]);

  const handleConceptClick = useCallback(async (concept: string, topicKey: string) => {
    setTopicMenu(null); 
    if (!topicKey) return;
    
    const session = state.sessions[topicKey];
    if (!session || session.isGenerating) return;
    
    if (state.selectedConcept === concept && state.currentTopic === topicKey) {
      setState(prev => ({ ...prev, selectedConcept: null }));
      return;
    }
    
    if (session.explanations[concept]) {
      setState(prev => ({ ...prev, currentTopic: topicKey, selectedConcept: concept }));
      return;
    }
    
    playSound('SEND');
    setState(prev => ({ ...prev, currentTopic: topicKey, selectedConcept: concept, isLoadingExplanation: true }));
    try {
      const explanation = await fetchExplanation(concept, session.topic, false);
      playSound('SUCCESS');
      setState(prev => {
        const currentSession = prev.sessions[topicKey];
        if (!currentSession) return prev;
        const updatedSession = { 
          ...currentSession, 
          explanations: { ...currentSession.explanations, [concept]: explanation } 
        };
        const stillInSameContext = prev.currentTopic === topicKey && prev.selectedConcept === concept;
        return {
          ...prev,
          sessions: { ...prev.sessions, [topicKey]: updatedSession },
          isLoadingExplanation: stillInSameContext ? false : prev.isLoadingExplanation
        };
      });
    } catch (err) {
      setState(prev => {
        if (prev.currentTopic !== topicKey || prev.selectedConcept !== concept) return prev;
        return { ...prev, error: 'Failed to explain concept.', isLoadingExplanation: false, selectedConcept: null };
      });
    }
  }, [state.sessions, state.currentTopic, state.selectedConcept, playSound]);

  const handleDeleteHistory = useCallback((topicKey: string) => {
    setState(prev => {
      const newSessions = { ...prev.sessions };
      delete newSessions[topicKey];
      const newHistory = prev.historyOrder.filter(k => k !== topicKey);
      
      let newCurrentTopic = prev.currentTopic;
      if (prev.currentTopic === topicKey) {
        newCurrentTopic = newHistory.length > 0 ? newHistory[0] : null;
      }
      
      return {
        ...prev,
        sessions: newSessions,
        historyOrder: newHistory,
        currentTopic: newCurrentTopic,
        selectedConcept: prev.currentTopic === topicKey ? null : prev.selectedConcept
      };
    });
    setTopicMenu(null);
  }, []);

  const handleRegenerate = useCallback(async (topicKey: string) => {
    const session = state.sessions[topicKey];
    if (!session) return;
    
    playSound('SEND');
    setState(prev => ({
      ...prev,
      sessions: {
        ...prev.sessions,
        [topicKey]: { ...session, isGenerating: true, concepts: [] }
      }
    }));
    
    try {
      const { emoji, concepts } = await fetchConcepts(session.topic);
      playSound('SUCCESS');
      setState(prev => ({
        ...prev,
        sessions: {
          ...prev.sessions,
          [topicKey]: { ...prev.sessions[topicKey], emoji, concepts, isGenerating: false }
        }
      }));
    } catch (err) {
      setState(prev => ({
        ...prev,
        error: 'Failed to regenerate.',
        sessions: {
          ...prev.sessions,
          [topicKey]: { ...prev.sessions[topicKey], isGenerating: false }
        }
      }));
    }
  }, [state.sessions, playSound]);

  const handleDefineTopic = useCallback(async (topicKey: string) => {
    const session = state.sessions[topicKey];
    if (!session) return;

    playSound('SEND');
    setState(prev => ({
      ...prev,
      sessions: {
        ...prev.sessions,
        [topicKey]: { ...session, isDefiningTopic: true, topicExplanation: undefined }
      }
    }));

    try {
      const explanation = await fetchExplanation('', session.topic, true);
      playSound('SUCCESS');
      setState(prev => ({
        ...prev,
        sessions: {
          ...prev.sessions,
          [topicKey]: { ...prev.sessions[topicKey], topicExplanation: explanation, isDefiningTopic: false }
        }
      }));
    } catch (err) {
      setState(prev => ({
        ...prev,
        error: 'Failed to define topic.',
        sessions: {
          ...prev.sessions,
          [topicKey]: { ...prev.sessions[topicKey], isDefiningTopic: false }
        }
      }));
    }
  }, [state.sessions, playSound]);

  // Keyboard navigation effect
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isHelpOpen) {
        if (e.key === 'Escape') setIsHelpOpen(false);
        return;
      }
      if (isSettingsOpen) {
        if (e.key === 'Escape') setIsSettingsOpen(false);
        return;
      }

      if (e.target instanceof HTMLInputElement) return;

      const isNarrow = window.innerWidth < 768;

      switch (e.key) {
        case 'ArrowRight':
          if (isNarrow) {
            // Cycle tabs in narrow view (NO LOOP)
            if (state.historyOrder.length > 1) {
              const currentIdx = state.historyOrder.findIndex(k => k === state.currentTopic);
              const nextIdx = currentIdx + 1;
              if (nextIdx < state.historyOrder.length) {
                handleSwitchTopic(state.historyOrder[nextIdx]);
              }
              setFocusArea('nav'); 
            }
          } else if (focusArea === 'nav' && state.historyOrder.length > 0) {
            setFocusArea('content');
            setFocusIndex(0);
          }
          break;
        case 'ArrowLeft':
          if (isNarrow) {
            // Cycle tabs in narrow view (NO LOOP)
            if (state.historyOrder.length > 1) {
              const currentIdx = state.historyOrder.findIndex(k => k === state.currentTopic);
              const nextIdx = currentIdx - 1;
              if (nextIdx >= 0) {
                handleSwitchTopic(state.historyOrder[nextIdx]);
              }
              setFocusArea('nav');
            }
          } else if (focusArea === 'content') {
            setFocusArea('nav');
            const activeIndex = state.historyOrder.findIndex(k => k === state.currentTopic);
            setFocusIndex(activeIndex >= 0 ? activeIndex : 0);
          }
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (isNarrow) {
            // Always move down A-Z list in narrow view
            setFocusArea('content');
            setFocusIndex(prev => Math.min(prev + 1, 25));
          } else if (focusArea === 'nav' && state.historyOrder.length > 0) {
            const nextIdx = (focusIndex + 1) % state.historyOrder.length;
            setFocusIndex(nextIdx);
            handleSwitchTopic(state.historyOrder[nextIdx]);
          } else if (focusArea === 'content' && state.currentTopic) {
            setFocusIndex(prev => Math.min(prev + 1, 25));
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (isNarrow) {
            // Always move up A-Z list in narrow view
            setFocusArea('content');
            setFocusIndex(prev => Math.max(prev - 1, 0));
          } else if (focusArea === 'nav' && state.historyOrder.length > 0) {
            const nextIdx = (focusIndex - 1 + state.historyOrder.length) % state.historyOrder.length;
            setFocusIndex(nextIdx);
            handleSwitchTopic(state.historyOrder[nextIdx]);
          } else if (focusArea === 'content' && state.currentTopic) {
            setFocusIndex(prev => Math.max(prev - 1, 0));
          }
          break;
        case 'Enter':
          if (focusArea === 'content' && state.currentTopic) {
            const session = state.sessions[state.currentTopic];
            if (session && session.concepts[focusIndex]) {
              handleConceptClick(session.concepts[focusIndex], state.currentTopic);
            }
          }
          break;
        case 'Escape':
          setState(prev => ({ ...prev, selectedConcept: null }));
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focusArea, focusIndex, state.historyOrder, state.currentTopic, state.sessions, isHelpOpen, isSettingsOpen, handleSwitchTopic, handleConceptClick]);

  useEffect(() => {
    if (focusArea === 'content' && state.currentTopic) {
      const session = state.sessions[state.currentTopic];
      if (session && session.concepts[focusIndex]) {
        const conceptKey = `${state.currentTopic}-${session.concepts[focusIndex]}-${focusIndex}`;
        const el = conceptRefs.current[conceptKey];
        const scrollableParent = sessionRefs.current[state.currentTopic];
        
        if (el && scrollableParent) {
          const parentHeight = scrollableParent.clientHeight;
          const scrollTop = scrollableParent.scrollTop;
          const itemTop = el.offsetTop;
          const itemHeight = el.offsetHeight;
          
          const bottomBuffer = 320; 
          const topBuffer = 80;

          if (itemTop + itemHeight > (scrollTop + parentHeight - bottomBuffer)) {
            scrollableParent.scrollTo({
              top: itemTop + itemHeight - parentHeight + bottomBuffer,
              behavior: 'smooth'
            });
          } else if (itemTop < scrollTop + topBuffer) {
            scrollableParent.scrollTo({
              top: Math.max(0, itemTop - topBuffer),
              behavior: 'smooth'
            });
          }
        }
      }
    } else if (focusArea === 'nav' && state.historyOrder[focusIndex]) {
      const el = tabRefs.current[state.historyOrder[focusIndex]];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [focusArea, focusIndex, state.currentTopic, state.sessions, state.historyOrder]);

  const markTopicExplanationAsTyped = useCallback((topicKey: string) => {
    setState(prev => {
      const session = prev.sessions[topicKey];
      if (!session || !session.topicExplanation || session.topicExplanation.isTyped) return prev;
      return {
        ...prev,
        sessions: {
          ...prev.sessions,
          [topicKey]: {
            ...session,
            topicExplanation: { ...session.topicExplanation, isTyped: true }
          }
        }
      };
    });
  }, []);

  const markConceptAsTyped = useCallback((topicKey: string, concept: string) => {
    setState(prev => {
      const session = prev.sessions[topicKey];
      if (!session || !session.explanations[concept] || session.explanations[concept].isTyped) return prev;
      return {
        ...prev,
        sessions: {
          ...prev.sessions,
          [topicKey]: {
            ...session,
            explanations: {
              ...session.explanations,
              [concept]: { ...session.explanations[concept], isTyped: true }
            }
          }
        }
      };
    });
  }, []);

  useEffect(() => {
    if (topicMenu) {
      lastOpenedMenuTopic.current = topicMenu.topic;
    } else if (lastOpenedMenuTopic.current) {
      markTopicExplanationAsTyped(lastOpenedMenuTopic.current);
      lastOpenedMenuTopic.current = null;
    }
  }, [topicMenu, markTopicExplanationAsTyped]);

  const availablePool = useMemo(() => {
    const activeTopics = new Set(state.historyOrder.map(h => h.toLowerCase()));
    return allSuggestions.filter(s => !activeTopics.has(s.toLowerCase()));
  }, [state.historyOrder, allSuggestions]);

  const calculateBatch = useCallback((pool: string[], startIndex: number) => {
    if (pool.length === 0) return { items: [], size: 0 };
    let currentTotalChars = 0;
    const items: string[] = [];
    for (let i = 0; i < 3; i++) {
      const item = pool[(startIndex + i) % pool.length];
      if (!item) break;
      const itemLength = item.length;
      if (items.length > 0 && currentTotalChars + itemLength > MAX_CUMULATIVE_CHARS) break;
      items.push(item);
      currentTotalChars += itemLength;
      if (itemLength >= MAX_CUMULATIVE_CHARS) break;
    }
    return { items, size: items.length };
  }, []);

  useEffect(() => {
    if (currentCycleSuggestions.length === 0 && availablePool.length > 0) {
      const { items, size } = calculateBatch(availablePool, suggestionGroupIndex);
      setCurrentCycleSuggestions(items);
      setLastBatchSize(size);
    }
  }, [availablePool, suggestionGroupIndex, calculateBatch]);

  const triggerSearch = async (topic: string) => {
    const sessionKey = topic.toLowerCase();
    const updatedClicked = new Set(clickedSuggestions).add(topic);
    setClickedSuggestions(updatedClicked);

    const allClicked = currentCycleSuggestions.every(s => updatedClicked.has(s));
    if (allClicked) {
      rotateSuggestions();
      setCycleResetToken(t => t + 1);
    }

    if (state.sessions[sessionKey]) {
      handleSwitchTopic(sessionKey);
      return;
    }
    
    playSound('SEND');
    setTabsCreatedSinceLastBrainstorm(prev => prev + 1);
    const placeholderSession: EncyclopediaSession = { topic, emoji: '', concepts: [], explanations: {}, isGenerating: true };
    
    setState(prev => ({
      ...prev,
      sessions: { ...prev.sessions, [sessionKey]: placeholderSession },
      historyOrder: [sessionKey, ...prev.historyOrder],
      currentTopic: sessionKey,
      selectedConcept: null,
      inputValue: '',
      error: null
    }));

    setTimeout(() => handleSwitchTopic(sessionKey), 100);

    try {
      const { emoji, concepts } = await fetchConcepts(topic);
      playSound('SUCCESS');
      setState(prev => {
        if (!prev.sessions[sessionKey]) return prev;
        return {
          ...prev,
          sessions: {
            ...prev.sessions,
            [sessionKey]: { ...prev.sessions[sessionKey], emoji, concepts, isGenerating: false }
          }
        };
      });
    } catch (err) {
      setState(prev => {
        const newSessions = { ...prev.sessions };
        delete newSessions[sessionKey];
        const newHistory = prev.historyOrder.filter(k => k !== sessionKey);
        return {
          ...prev,
          sessions: newSessions,
          historyOrder: newHistory,
          error: `Failed to generate: ${topic}`,
          currentTopic: newHistory.length > 0 ? newHistory[0] : null
        };
      });
    }
  };

  const rotateSuggestions = useCallback(() => {
    setIsVisible(false);
    setTimeout(() => {
      setPriorityQueue(prevQueue => {
        if (prevQueue.length > 0) {
          const { items, size } = calculateBatch(prevQueue, 0);
          setCurrentCycleSuggestions(items);
          setLastBatchSize(size);
          return prevQueue.slice(size);
        } else {
          setSuggestionGroupIndex(prevIndex => {
            const nextStartIndex = (prevIndex + lastBatchSize) % Math.max(1, availablePool.length);
            const { items, size } = calculateBatch(availablePool, nextStartIndex);
            setCurrentCycleSuggestions(items);
            setLastBatchSize(size);
            return nextStartIndex;
          });
          return [];
        }
      });
      setClickedSuggestions(new Set());
      setTimeout(() => { setIsVisible(true); }, 50);
    }, TRANSITION_DURATION);
  }, [availablePool, lastBatchSize, calculateBatch]);

  useEffect(() => {
    const cycleInterval = setInterval(() => {
      rotateSuggestions();
    }, CYCLE_DURATION);
    return () => clearInterval(cycleInterval);
  }, [rotateSuggestions, cycleResetToken]);

  useEffect(() => {
    if (tabsCreatedSinceLastBrainstorm >= 5 && !isBackgroundThinking) {
      const fetchNewIdeas = async () => {
        setIsBackgroundThinking(true);
        try {
          const activeTopics = state.historyOrder.map(k => state.sessions[k].topic);
          const newIdeas = await generateNewSuggestions(allSuggestions, activeTopics);
          if (newIdeas && newIdeas.length > 0) {
            setGeneratedSuggestions(prev => [...prev, ...newIdeas]);
            setTabsCreatedSinceLastBrainstorm(0);
          }
        } catch (e) {
          console.error("Failed to generate background suggestions:", e);
        } finally {
          setIsBackgroundThinking(false);
        }
      };
      fetchNewIdeas();
    }
  }, [tabsCreatedSinceLastBrainstorm, isBackgroundThinking, state.historyOrder, state.sessions, allSuggestions]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const topic = state.inputValue.trim();
    if (topic) triggerSearch(topic);
  };

  const handleResetClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setResetMenu({ x: rect.left, y: rect.bottom + 10 });
  };

  const confirmReset = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(`${STORAGE_KEY}_generated_suggestions`);
    setGeneratedSuggestions([]);
    setPriorityQueue([]);
    setSuggestionGroupIndex(0);
    setCurrentCycleSuggestions([]); 
    setLastBatchSize(3);
    setClickedSuggestions(new Set());
    setTabsCreatedSinceLastBrainstorm(0);
    setCycleResetToken(t => t + 1);
    setState({
      currentTopic: null,
      sessions: {},
      historyOrder: [],
      isLoadingConcepts: false,
      selectedConcept: null,
      isLoadingExplanation: false,
      error: null,
      inputValue: '',
    });
    setResetMenu(null);
    setTopicMenu(null);
  };

  const openMenu = (topicKey: string, x: number, y: number) => {
    setTopicMenu({ topic: topicKey, x, y });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('.contextual-menu')) return;
      setTopicMenu(null);
      setResetMenu(null);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleClickOutside, true);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleClickOutside, true);
    };
  }, []);

  const STARTING_HUE = 10;
  const HUE_STEPS = 27; 
  const INACTIVE_TAB_COLOR = '#cccccc';

  return (
    <div className="flex justify-center h-screen w-full bg-black text-white font-['Jost'] selection:bg-white selection:text-black overflow-hidden relative">
      <div className={`w-full max-w-7xl flex flex-col md:flex-row h-full relative transition-all duration-300 ${isHelpOpen || isSettingsOpen ? 'opacity-40 scale-[0.99] pointer-events-none' : 'opacity-100 scale-100'}`}>
        <aside className="flex-none flex flex-col md:w-96 bg-black z-20 md:py-12">
          <div className="flex-shrink-0 h-14 md:h-auto flex items-center justify-between px-6 md:pl-3 md:pr-0 md:mb-8 border-b border-white/30 md:border-b-0 bg-black">
            <div className="text-[10px] md:text-xs font-normal tracking-[0.2em] text-neutral-400 uppercase whitespace-nowrap">
               Knowledge-Topics
            </div>
            <div className="flex items-center gap-3 md:gap-0.5">
              <NavButton onClick={() => setIsSoundEnabled(!isSoundEnabled)} label={isSoundEnabled ? "Mute" : "Unmute"}>
                {isSoundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </NavButton>
              <NavButton onClick={toggleFullscreen} label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}>
                {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
              </NavButton>
              <NavButton onClick={handleResetClick} label="Reset">
                <RotateCcw size={14} />
              </NavButton>
              <NavButton onClick={() => setIsSettingsOpen(true)} label="Settings">
                <Settings size={14} />
              </NavButton>
              <NavButton onClick={() => setIsHelpOpen(true)} label="About">
                <HelpCircle size={14} />
              </NavButton>
            </div>
          </div>
          <nav ref={navRef} className={`flex-none flex md:flex-col items-center md:items-start overflow-x-auto md:overflow-x-hidden md:overflow-y-auto no-scrollbar px-6 md:px-0 gap-2 md:gap-1 border-b border-white/30 md:border-b-0 bg-black ${state.historyOrder.length > 0 ? 'h-14 md:h-auto' : 'hidden md:flex md:h-auto'}`}>
            {state.historyOrder.map((topicKey, idx) => {
              const session = state.sessions[topicKey];
              const isActive = state.currentTopic === topicKey;
              // Only show focus state in desktop view
              const isFocused = focusArea === 'nav' && focusIndex === idx && window.innerWidth >= 768;
              return (
                <div key={topicKey} ref={(el) => { tabRefs.current[topicKey] = el; }} onClick={(e) => { e.stopPropagation(); handleSwitchTopic(topicKey); setFocusArea('nav'); setFocusIndex(idx); }} className={`group relative flex-shrink-0 md:w-full flex items-center justify-between cursor-pointer transition-all duration-300 select-none px-2 py-1 md:px-3 md:py-2 rounded-md ${isFocused ? 'bg-white/10' : 'hover:bg-white/5'}`}>
                  <div className="flex items-center gap-3">
                     <span className={`text-xl transition-colors ${session.isGenerating ? 'text-neutral-700' : ''}`}>{session.isGenerating ? '●' : (session.emoji || '📄')}</span>
                     <span className={`text-lg md:text-2xl font-bold whitespace-nowrap transition-all ${isActive ? 'underline decoration-1 underline-offset-4' : ''}`} style={{ color: session.isGenerating ? '#525252' : (isActive ? 'white' : INACTIVE_TAB_COLOR) }}>
                       {formatConcept(session.topic)}
                     </span>
                  </div>
                  <button 
                    onClick={(e) => { e.stopPropagation(); const rect = e.currentTarget.getBoundingClientRect(); openMenu(topicKey, rect.left, rect.bottom + 10); }}
                    className="p-1.5 text-neutral-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 md:block hidden"
                  >
                    <MoreVertical size={16} />
                  </button>
                </div>
              );
            })}
          </nav>
        </aside>

        <div className="hidden md:block w-px bg-white/10 my-12 mx-8 self-stretch flex-shrink-0" />

        <main className="flex-1 flex flex-col relative h-full overflow-hidden">
          <div ref={scrollContainerRef} className="flex-1 flex flex-row md:flex-col overflow-x-auto md:overflow-x-hidden md:overflow-y-hidden snap-x snap-mandatory md:snap-none no-scrollbar h-full">
            {state.historyOrder.length === 0 ? (
              <div className="flex-shrink-0 w-full h-full flex flex-col items-center justify-center p-12 text-center text-white font-light text-2xl gap-3">
                <span>Start exploring</span>
                <ArrowDown size={28} strokeWidth={1.5} />
              </div>
            ) : (
              state.historyOrder.map((topicKey) => {
                const session = state.sessions[topicKey];
                const isActive = state.currentTopic === topicKey;
                return (
                  <div key={topicKey} data-topic-key={topicKey} ref={(el) => { sessionRefs.current[topicKey] = el; }} style={{ scrollSnapStop: 'always' }} className={`flex-shrink-0 w-full md:w-full h-full snap-start md:snap-align-none overflow-y-auto no-scrollbar border-b border-white/10 px-6 pt-6 pb-64 md:px-12 md:pt-12 md:pb-80 last:border-b-0 ${!isActive ? 'md:hidden' : 'md:block'}`}>
                    <div className="flex flex-col gap-3 md:gap-6 max-w-3xl mx-auto pt-4 md:pt-0">
                      {session.isGenerating ? (
                        <div className="flex flex-col gap-3 md:gap-6">
                          {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter, i) => {
                            const hue = (STARTING_HUE + (i * (360 / HUE_STEPS))) % 360;
                            const dotsArray = ['', '.', '..', '...'];
                            const dots = dotsArray[(loadingTick + Math.floor(i / 8)) % dotsArray.length];
                            return (
                              <div key={letter} className="flex flex-col items-start">
                                <span className="text-3xl md:text-3xl lg:text-4xl leading-tight tracking-tight font-bold block" style={{ color: `hsl(${hue}, 60%, 60%)` }}>
                                  {letter} <span className="font-normal opacity-50">{dots}</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <>
                          {session.concepts.map((concept, index) => {
                            const isSelected = state.selectedConcept === concept && isActive;
                            const isOtherSelected = state.selectedConcept !== null && isActive && !isSelected;
                            const isFocused = focusArea === 'content' && isActive && focusIndex === index;
                            const explanation = session.explanations[concept];
                            const hue = (STARTING_HUE + (index * (360 / HUE_STEPS))) % 360;
                            const colorMain = `hsl(${hue}, 60%, 60%)`;
                            
                            const conceptKey = `${topicKey}-${concept}-${index}`;

                            return (
                              <div key={conceptKey} ref={(el) => { conceptRefs.current[conceptKey] = el; }} className={`group flex flex-col items-start transition-all duration-500 ease-in-out ${(isOtherSelected && !isFocused) ? 'opacity-30 hover:opacity-100' : 'opacity-100'}`}>
                                <div onClick={(e) => { e.stopPropagation(); setFocusArea('content'); setFocusIndex(index); handleConceptClick(concept, topicKey); }} className="text-left cursor-pointer w-full outline-none">
                                  <div className="text-3xl md:text-3xl lg:text-4xl leading-tight tracking-tight block whitespace-normal">
                                    <div style={{ color: colorMain }} className={`inline-block transition-all ${(isSelected || isFocused) ? 'underline decoration-1 underline-offset-4 md:underline-offset-8' : ''}`}>
                                      <ConceptNameTypewriter text={concept} staggerDelay={index * 16} />
                                    </div>
                                    {isSelected && (
                                      <span style={{ color: colorMain }} className="font-normal opacity-90">
                                        : {(isSelected && state.isLoadingExplanation) && <Ellipses />}
                                        {explanation && (
                                          <>
                                            {explanation.isTyped ? <span>{explanation.text}</span> : <Typewriter text={explanation.text} onComplete={() => markConceptAsTyped(topicKey, concept)} />}
                                            {explanation.isTyped && explanation.sources && (
                                              <div className="flex flex-wrap gap-2 mt-3 animate-in fade-in duration-500">
                                                {explanation.sources.map((src, sIdx) => (
                                                  <a key={sIdx} href={src.uri} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1 bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-400 hover:text-white transition-colors">
                                                    <ExternalLink size={10} /> {new URL(src.uri).hostname.replace('www.', '')}
                                                  </a>
                                                ))}
                                              </div>
                                            )}
                                          </>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="absolute bottom-0 left-0 right-0 p-6 md:p-12 bg-gradient-to-t from-black via-black to-transparent z-10 pointer-events-none">
            <div className="max-w-3xl mx-auto pointer-events-auto">
              <form onSubmit={handleSearch} className="flex items-center border bg-black/95 transition-all duration-300 border-neutral-600">
                <input ref={inputRef} type="text" value={state.inputValue} onFocus={() => setFocusArea('nav')} onChange={(e) => setState(prev => ({ ...prev, inputValue: e.target.value }))} placeholder="Name any topic ..." className="w-full py-4 md:py-5 px-6 bg-transparent text-lg md:text-xl outline-none text-neutral-200 placeholder:text-neutral-500 font-light" autoCapitalize="none" autoComplete="off" spellCheck="false" />
                <button type="submit" disabled={!state.inputValue.trim()} className="px-6 py-4 md:py-5 flex items-center justify-center text-white hover:opacity-100 opacity-60 transition-all disabled:opacity-20 outline-none">
                  <ArrowRight size={24} strokeWidth={1.5} />
                </button>
              </form>
              <div className="mt-[18px] overflow-hidden h-12">
                <div className="flex gap-3">
                  {currentCycleSuggestions.map((s, i) => (
                    <button key={`${s}-${i}`} onClick={() => triggerSearch(s)} className={`text-left text-base md:text-lg tracking-wide h-10 px-4 flex items-center whitespace-nowrap font-light bg-black border border-neutral-600 outline-none transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'} ${clickedSuggestions.has(s) ? 'text-neutral-600' : 'text-white'}`}>
                      {formatConcept(s)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </main>

        {topicMenu && (
          <div className="contextual-menu fixed z-50 bg-black border border-neutral-700 rounded-none shadow-2xl overflow-hidden w-[220px] animate-in fade-in zoom-in-95 duration-200" style={{ left: Math.min(topicMenu.x, window.innerWidth - 230), top: topicMenu.y }}>
            <div className="py-1">
              {state.sessions[topicMenu.topic]?.topicExplanation && (
                <div className="px-4 py-3 bg-neutral-900/50 border-b border-neutral-800 text-[15px] text-neutral-300 leading-relaxed animate-in fade-in duration-300">
                  {state.sessions[topicMenu.topic].topicExplanation.isTyped ? (
                    <span>{state.sessions[topicMenu.topic].topicExplanation.text}</span>
                  ) : (
                    <Typewriter text={state.sessions[topicMenu.topic].topicExplanation.text} onComplete={() => markTopicExplanationAsTyped(topicMenu.topic)} />
                  )}
                </div>
              )}
              <button onClick={() => handleDefineTopic(topicMenu.topic)} className="w-full text-left px-4 py-3 text-white hover:bg-neutral-800 flex items-center gap-3 text-[15px] outline-none">
                <BookOpen size={17} className={state.sessions[topicMenu.topic]?.isDefiningTopic ? 'animate-pulse' : ''} /> 
                {state.sessions[topicMenu.topic]?.isDefiningTopic ? 'Defining...' : 'Define'}
              </button>
              <button onClick={() => handleRegenerate(topicMenu.topic)} className="w-full text-left px-4 py-3 text-white hover:bg-neutral-800 flex items-center gap-3 text-[15px] outline-none">
                <RefreshCw size={17} className={state.sessions[topicMenu.topic]?.isGenerating ? 'animate-spin' : ''} /> 
                Regenerate A-Z
              </button>
              <button onClick={() => handleDeleteHistory(topicMenu.topic)} className="w-full text-left px-4 py-3 text-white hover:bg-neutral-800 flex items-center gap-3 text-[15px] outline-none">
                <Trash2 size={17} /> Delete
              </button>
            </div>
          </div>
        )}

        {resetMenu && (
          <div className="contextual-menu fixed z-50 bg-black border border-neutral-700 rounded-none shadow-2xl py-0 min-w-[180px] animate-in fade-in zoom-in-95 duration-200" style={{ left: Math.min(resetMenu.x, window.innerWidth - 190), top: resetMenu.y }}>
            <div className="px-4 py-3 text-neutral-200 text-[16px] border-b border-neutral-800">Reset everything?</div>
            <button onClick={() => confirmReset()} className="w-full text-left px-4 py-3 text-white hover:bg-neutral-800 flex items-center gap-3 text-base outline-none">Ok</button>
            <button onClick={() => setResetMenu(null)} className="w-full text-left px-4 py-3 text-white hover:bg-neutral-800 flex items-center gap-3 text-base outline-none">Cancel</button>
          </div>
        )}
      </div>

      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6 animate-in fade-in duration-300">
           <div className="max-w-md w-full bg-black border border-neutral-700 p-8 text-left animate-in fade-in zoom-in-95 duration-200 shadow-2xl">
             <div className="text-[10px] md:text-xs font-normal tracking-[0.2em] text-neutral-400 uppercase mb-6 flex justify-between items-center">
               <span>Settings</span>
               <button onClick={() => setIsSettingsOpen(false)} className="hover:text-white transition-colors">Close</button>
             </div>
             
             <div className="space-y-6">
               <div className="space-y-2">
                 <label className="block text-sm text-neutral-400 font-light">Gemini API Key</label>
                 <input 
                   type="password" 
                   value={settingsForm.geminiKey} 
                   onChange={(e) => setSettingsForm(prev => ({ ...prev, geminiKey: e.target.value }))}
                   placeholder="Enter Google Gemini API Key"
                   className="w-full bg-neutral-900 border border-neutral-800 p-3 text-sm text-white placeholder-neutral-600 outline-none focus:border-neutral-600 transition-colors"
                 />
                 <div className="text-[10px] text-neutral-500">Required for standard operation.</div>
               </div>

               <div className="w-full h-px bg-neutral-800/50" />

               <div className="space-y-4 opacity-70 hover:opacity-100 transition-opacity">
                 <div className="text-xs text-neutral-400 uppercase tracking-wider font-semibold">Universal OpenAI Compatible</div>
                 <div className="space-y-2">
                   <label className="block text-sm text-neutral-400 font-light">Base URL</label>
                   <input 
                     type="text" 
                     value={settingsForm.openaiBaseUrl} 
                     onChange={(e) => setSettingsForm(prev => ({ ...prev, openaiBaseUrl: e.target.value }))}
                     placeholder="https://api.openai.com/v1"
                     className="w-full bg-neutral-900 border border-neutral-800 p-3 text-sm text-white placeholder-neutral-600 outline-none focus:border-neutral-600 transition-colors"
                   />
                 </div>
                 <div className="space-y-2">
                   <label className="block text-sm text-neutral-400 font-light">Model Name</label>
                   <input 
                     type="text" 
                     value={settingsForm.openaiModel} 
                     onChange={(e) => setSettingsForm(prev => ({ ...prev, openaiModel: e.target.value }))}
                     placeholder="e.g. gpt-4o, llama3 (Defaults to gpt-4o)"
                     className="w-full bg-neutral-900 border border-neutral-800 p-3 text-sm text-white placeholder-neutral-600 outline-none focus:border-neutral-600 transition-colors"
                   />
                 </div>
                 <div className="space-y-2">
                   <label className="block text-sm text-neutral-400 font-light">API Key</label>
                   <input 
                     type="password" 
                     value={settingsForm.openaiKey} 
                     onChange={(e) => setSettingsForm(prev => ({ ...prev, openaiKey: e.target.value }))}
                     placeholder="sk-..."
                     className="w-full bg-neutral-900 border border-neutral-800 p-3 text-sm text-white placeholder-neutral-600 outline-none focus:border-neutral-600 transition-colors"
                   />
                 </div>
               </div>

               <button 
                 onClick={handleSaveSettings}
                 className="w-full py-3 bg-white text-black font-medium text-sm hover:bg-neutral-200 transition-colors mt-2"
               >
                 Save Configuration
               </button>
             </div>
           </div>
        </div>
      )}

      {isHelpOpen && (
        <div onClick={() => setIsHelpOpen(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div onClick={(e) => e.stopPropagation()} className="max-w-md w-full bg-black border border-neutral-700 p-8 text-left animate-in fade-in zoom-in-95 duration-200 select-text shadow-2xl">
            <div className="text-[10px] md:text-xs font-normal tracking-[0.2em] text-neutral-400 uppercase mb-6">Knowledge-Topics v1.0</div>
            <div className="text-base md:text-lg font-light text-neutral-300 leading-relaxed space-y-4">
              <p>This experiment lets you explore knowledge on any topic. Input a key word to generate a list of 27 concepts with bite-sized definitions.</p>
              <p>Code is open-source. Built with Gemini 3 Flash and Google Search. Original author <a href="https://x.com/alexanderchen" target="_blank" rel="noopener noreferrer" className="text-white hover:underline underline-offset-4 decoration-1">@alexanderchen</a>, updated by Gigamaster.</p>
            </div>
          </div>
        </div>
      )}

      {isBackgroundThinking && <div className="fixed bottom-8 right-8 text-white/40 text-sm pointer-events-none select-none z-50"><Ellipses /></div>}
      {state.error && <div className="fixed top-8 left-1/2 -translate-x-1/2 bg-neutral-900 border border-red-900 text-red-200 px-6 py-3 rounded text-xs tracking-widest z-[60] shadow-2xl uppercase">{state.error}</div>}
    </div>
  );
};

export default App;
