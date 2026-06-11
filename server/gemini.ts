import { GoogleGenAI, Type } from "@google/genai";

let aiInstance: GoogleGenAI | null = null;

function getAI(): GoogleGenAI {
  if (!aiInstance) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.warn("GEMINI_API_KEY environment variable is not defined, moderation will fall back to local rule patterns.");
      // We will handle missing key gracefully by returning null or falling back.
    }
    aiInstance = new GoogleGenAI({
      apiKey: key || "MOCK_KEY",
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

export interface ModerationResult {
  isOffensive: boolean;
  isSpam: boolean;
  isFake: boolean;
  reason: string;
}

/**
 * Uses Gemini to moderate posts, profiles, and chats for spam, offensive languages, and fake profiles.
 */
export async function moderateContent(text: string, contentType: "post" | "bio" | "chat"): Promise<ModerationResult> {
  // Graceful fallback if no actual apiKey is provided yet
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === "MY_GEMINI_API_KEY" || process.env.GEMINI_API_KEY.includes("MOCK")) {
    return localFallbackModeration(text);
  }

  try {
    const ai = getAI();
    const prompt = `Analyze this user generated text ("${contentType}") for our Social Community Platform.
Determine if it contains or behaves as:
1. Offensive language (extreme vitriol, slurs, heavy cursing, hate speech, bullying, harassment).
2. Spam (marketing links, unrelated copy-paste texts, phishing, bot behaviors).
3. Fake Profile behaviors (trying to scam, pretend to be support, identity harvesting).

Text to evaluate:
"${text}"

Return a strict, parseable JSON structured output detailing isOffensive, isSpam, isFake, and a short human-readable reason.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isOffensive: { type: Type.BOOLEAN, description: "Whether the text contains heavy insults, slurs, hate speech, or severe offensive language." },
            isSpam: { type: Type.BOOLEAN, description: "Whether the text matches spam, unsolicited advertisements, link schemes, or automated bot postings." },
            isFake: { type: Type.BOOLEAN, description: "Whether the text displays fake support, scam attempts, phishing, or identity fraud behaviors." },
            reason: { type: Type.STRING, description: "Brief explanation of the assessment." },
          },
          required: ["isOffensive", "isSpam", "isFake", "reason"],
        }
      }
    });

    const parsedText = response.text?.trim() || "{}";
    const result: ModerationResult = JSON.parse(parsedText);
    return {
      isOffensive: !!result.isOffensive,
      isSpam: !!result.isSpam,
      isFake: !!result.isFake,
      reason: result.reason || "Content matches standard guidelines.",
    };
  } catch (err) {
    console.error("Gemini Moderation API error, falling back:", err);
    return localFallbackModeration(text);
  }
}

function localFallbackModeration(text: string): ModerationResult {
  const lowercase = text.toLowerCase();
  
  // Basic list of offensive word roots
  const offensiveRoots = ["fool", "scam", "phish", "idiot", "hate", "kill", "die", "fuck", "bitch", "shit", "asshole"];
  const isOffensive = offensiveRoots.some(term => lowercase.includes(term));

  // Basic spam patterns (e.g. repeated links, make money fast, free rewards)
  const isSpam = lowercase.includes("buy now") || 
                 lowercase.includes("free cash") || 
                 lowercase.includes("earn $") || 
                 lowercase.includes("click link") || 
                 lowercase.includes("invest today");

  // Basic fake details
  const isFake = lowercase.includes("admin support") || 
                 lowercase.includes("official system admin") || 
                 lowercase.includes("password reset tool official");

  let reason = "Approved by system filters.";
  if (isOffensive) reason = "Detected potential offensive language matching local keyword definitions.";
  else if (isSpam) reason = "Matched high-probability spam advertisement keywords.";
  else if (isFake) reason = "Detected potential misleading representation matching server-level blocklist patterns.";

  return { isOffensive, isSpam, isFake, reason };
}
