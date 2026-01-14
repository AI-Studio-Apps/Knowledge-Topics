
import { GoogleGenAI, Type } from "@google/genai";
import { ConceptExplanation } from "../types";

// Helper to check for OpenAI Config
const getOpenAIConfig = () => {
  const baseUrl = localStorage.getItem('openai_base_url');
  const apiKey = localStorage.getItem('openai_api_key');
  const model = localStorage.getItem('openai_model') || 'gpt-4o';
  // We require Base URL and Key to switch modes. 
  if (baseUrl && apiKey) return { baseUrl, apiKey, model };
  return null;
};

const callOpenAI = async (messages: any[], jsonMode: boolean = false): Promise<string> => {
  const { baseUrl, apiKey, model } = getOpenAIConfig()!;
  
  // Ensure we hit the chat completions endpoint if the user just provided the base "v1" url
  let url = baseUrl;
  if (!url.endsWith('/chat/completions')) {
     // Remove trailing slash if present then append path
     url = url.replace(/\/$/, '') + '/chat/completions';
  }

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
  };
  
  const body: any = {
    model,
    messages,
  };
  
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }
  
  try {
    const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
    });

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`OpenAI API Error ${res.status}: ${errText}`);
    }

    const data = await res.json();
    return data.choices?.[0]?.message?.content || "";
  } catch (e: any) {
    console.error("OpenAI Call Failed", e);
    throw new Error(e.message || "Unknown OpenAI Error");
  }
}

// Initialize the GoogleGenAI client using the provided API key from local storage or environment variables.
const getAIClient = () => {
  const localKey = localStorage.getItem('gemini_api_key');
  const apiKey = localKey || process.env.API_KEY;
  
  if (!apiKey) {
    throw new Error("API Key not found. Please configure it in Settings.");
  }
  
  return new GoogleGenAI({ apiKey });
};

export const fetchConcepts = async (topic: string): Promise<{ emoji: string; concepts: string[] }> => {
  const openAI = getOpenAIConfig();
  const promptText = `Generate exactly ONE relevant emoji character and a list of exactly 26 distinct and interesting terms related to: "${topic}". 
The "emoji" field MUST be a single actual emoji character.
There must be exactly one term starting with each letter of the alphabet from A to Z, in alphabetical order. 

CRITICAL: Aim for a rich, curiosity-driven mix of the following:
1. CONCEPTS: Theoretical branches, niche terminology, or deep sub-topics that a student of the subject would find fascinating.
2. PEOPLE: Key influential figures, innovators, artists, or thinkers synonymous with the topic.
3. ENTITIES: Iconic organizations, specific famous works, notable geographic sites, or specialized tools and instruments.

Avoid generic adjectives. Focus on specific nouns and established terms that provoke curiosity.
TONE: Maintain an inviting, curious, and generally positive atmosphere. Actively avoid concepts that are bleak, scary, violent, or depressing.

BREVITY RULES:
1. LEAN HEAVILY TOWARDS 1-2 WORDS. Use 2 only when absolutely necessary for the term's meaning.
2. NO REDUNDANCY: Do NOT use words like "Aesthetic", "Style", "Movement", "Culture", or "Trends" if the core word suffices (e.g., "Shoegaze" instead of "Shoegaze aesthetic").
3. NO ARTICLES: Do NOT include "The" or "A". (e.g., "Renaissance" instead of "The Renaissance").
4. EXAMPLES: "Bauhaus", "Coltrane", "Darmstadt", "Entropy", "Feynman", "Graphic design".

Return the result as a raw JSON object with two fields: "emoji" (string) and "concepts" (array of strings).`;

  if (openAI) {
      try {
        const jsonStr = await callOpenAI([
            { role: "system", content: "You are a helpful assistant that outputs strict JSON." },
            { role: "user", content: promptText }
        ], true);
        const data = JSON.parse(jsonStr || '{}');
        // Handle emoji logic (same as original)
        let emoji = data.emoji || '📖';
        if (emoji.length > 8) {
           const emojiMatch = emoji.match(/[\u{1F300}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/u);
           emoji = emojiMatch ? emojiMatch[0] : '📖';
        }
        return { emoji, concepts: data.concepts || [] };
      } catch (e) {
        console.error("OpenAI Fetch Concepts Error", e);
        return { emoji: '📖', concepts: [] };
      }
  }

  // Fallback to Gemini Logic
  const ai = getAIClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: promptText,
    config: {
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          emoji: { 
            type: Type.STRING,
            description: "A single emoji character representing the topic."
          },
          concepts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["emoji", "concepts"],
      },
    },
  });

  try {
    const data = JSON.parse(response.text || '{}');
    let emoji = data.emoji || '📖';
    if (emoji.length > 8) {
       const emojiMatch = emoji.match(/[\u{1F300}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/u);
       emoji = emojiMatch ? emojiMatch[0] : '📖';
    }

    return {
      emoji: emoji,
      concepts: data.concepts || [],
    };
  } catch (error) {
    console.error("Failed to parse concepts:", error);
    return { emoji: '📖', concepts: [] };
  }
};

export const fetchExplanation = async (concept: string, topic: string, isTopic: boolean = false): Promise<ConceptExplanation> => {
  const openAI = getOpenAIConfig();
  
  const prompt = isTopic 
    ? `Define this term: "${topic}". Strictly 12 words or fewer. Concise, no full sentences.`
    : `the current topic is "${topic}". Define "${concept}" within that context.
       Requirements:
       1. Max 15 words total. 
       2. No full sentences.
       3. Plain text only.
       4. Concise, punchy, and clear.`;

  if (openAI) {
      // OpenAI does not support Google Search grounding easily, so we return text only.
      try {
        const text = await callOpenAI([
             { role: "system", content: "You are a concise encyclopedia." },
             { role: "user", content: prompt }
        ], false); // No strict JSON needed, just text
        return { text: text.trim(), sources: [] };
      } catch (e) {
        return { text: "No explanation available.", sources: [] };
      }
  }

  // Gemini Logic
  const ai = getAIClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingBudget: 0 },
      tools: [{ googleSearch: {} }],
    },
  });

  const text = (response.text || "No explanation available.").trim();
  const sources: { uri: string; title: string }[] = [];

  const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
  if (groundingMetadata?.groundingChunks) {
    groundingMetadata.groundingChunks.forEach((chunk: any) => {
      if (chunk.web) {
        sources.push({
          uri: chunk.web.uri,
          title: chunk.web.title,
        });
      }
    });
  }

  return { text, sources };
};

export const generateNewSuggestions = async (currentPool: string[], activeTopics: string[]): Promise<string[]> => {
  const openAI = getOpenAIConfig();
  const prompt = `You are an expert curator for an Knowledge by Topic.
The user is exploring: [${activeTopics.join(', ')}].
Current suggestion pool: [${currentPool.join(', ')}].

Generate exactly 9 NEW unique high-level "Conceptual Domains".
You MUST provide exactly 3 ideas for EACH of these three categories:

1. AREA OF INTEREST/STUDY (3 ideas): Classic, academic, or formal areas of study.
   (Examples: Mycology, acoustics, linguistics, neuroscience, geometry)

2. CASUAL FUN HOBBIES (3 ideas): Approachable or niche hobbies/activities.
   (Examples: Surfing, woodworking, baking, chess, birding)

3. CULTURAL ERA / GENRE OF INTEREST (3 ideas): Specific time periods, music genres, art movements, or cultural subcultures.
   (Examples: 90s indie rock, 1800s tech, shoegaze, swing era jazz, Bauhaus, cyberpunk)

STRICT CONSTRAINTS:
- NO EMOJIS: Return plain text only. Do NOT include emoji characters in the strings.
- NO DUPLICATES: Do NOT repeat anything from the current pool provided above.
- NO ARTICLES/METADATA: Do NOT include "The", "A", "Style", or "Aesthetic".
- POSITIVE TONE: Stay curious and inviting. Avoid bleak or violent topics.
- BREVITY: 1-2 words mostly. 3 words maximum.

Return strictly as a flat JSON array of 9 strings.`;

  if (openAI) {
      try {
          const jsonStr = await callOpenAI([
              { role: "system", content: "You are a curator. Output a JSON array of strings." },
              { role: "user", content: prompt }
          ], true);
          return JSON.parse(jsonStr || '[]');
      } catch (e) {
          return [];
      }
  }

  const ai = getAIClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: { type: Type.STRING }
      }
    }
  });

  try {
    return JSON.parse(response.text || '[]');
  } catch (e) {
    console.error("Failed to parse new suggestions:", e);
    return [];
  }
};
