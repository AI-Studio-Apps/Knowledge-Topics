
export interface ConceptExplanation {
  text: string;
  sources: {
    uri: string;
    title: string;
  }[];
  isTyped?: boolean;
}

export interface EncyclopediaSession {
  topic: string;
  emoji?: string;
  concepts: string[];
  explanations: Record<string, ConceptExplanation>;
  topicExplanation?: ConceptExplanation;
  isGenerating?: boolean;
  isDefiningTopic?: boolean;
}

export interface AppState {
  currentTopic: string | null;
  sessions: Record<string, EncyclopediaSession>;
  historyOrder: string[];
  isLoadingConcepts: boolean;
  selectedConcept: string | null;
  isLoadingExplanation: boolean;
  error: string | null;
  inputValue: string;
}
