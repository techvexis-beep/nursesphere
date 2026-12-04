import { NextResponse } from 'next/server';
import { getAgentConfig, AgentType } from '@/lib/ai-agents';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { message, agentId = 'study-tutor', context, conversationHistory } = body;

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    // Validate agent type
    const validAgentTypes: AgentType[] = [
      'study-tutor',
      'migration-advisor',
      'motivation',
      'job-match',
      'community-assistant',
    ];
    const agent: AgentType = validAgentTypes.includes(agentId)
      ? agentId
      : 'study-tutor';

    const agentConfig = getAgentConfig(agent);

    // Build system prompt with agent-specific instructions
    const systemPrompt = agentConfig.systemPrompt;

    // Build conversation context from history
    let conversationContext = '';
    if (conversationHistory && Array.isArray(conversationHistory)) {
      conversationContext = conversationHistory
        .map(
          (entry: { role: string; content: string }) =>
            `${entry.role === 'user' ? 'User' : 'Assistant'}: ${entry.content}`
        )
        .join('\n');
    }

    const fullPrompt = context
      ? `${systemPrompt}\n\nContext: ${context}\n\nConversation:\n${conversationContext}\n\nUser question: ${message}`
      : `${systemPrompt}\n\nConversation:\n${conversationContext}\n\nUser question: ${message}`;

    // Check if Gemini API key is configured
    if (!GEMINI_API_KEY || GEMINI_API_KEY === 'AIzaSyAlN1EleApuTDHkr-LwEufCRS4q8ouy9rs') {
      // Graceful fallback when API key is not configured
      const fallbackResponse = getFallbackResponse(agent, message);
      return NextResponse.json({
        response: fallbackResponse,
        success: true,
        agent,
        fallback: true,
      });
    }

    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': GEMINI_API_KEY,
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: fullPrompt }] }],
        generationConfig: {
          maxOutputTokens: agentConfig.maxTokens,
          temperature: agentConfig.temperature,
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('Gemini API error:', errorData);
      return NextResponse.json(
        {
          error: 'Failed to get AI response',
          details: errorData,
          agent,
        },
        { status: response.status }
      );
    }

    const data = await response.json();

    if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
      return NextResponse.json({ error: 'Invalid API response', agent }, { status: 500 });
    }

    const aiResponse = data.candidates[0].content.parts[0].text;

    return NextResponse.json({
      response: aiResponse,
      success: true,
      agent,
    });
  } catch (error: any) {
    console.error('AI API error:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

/**
 * Fallback response when Gemini API key is not configured.
 * Provides agent-specific helpful responses without external API calls.
 */
function getFallbackResponse(agent: AgentType, message: string): string {
  const agentConfig = getAgentConfig(agent);

  const fallbackResponses: Record<AgentType, string> = {
    'study-tutor': `I'm the NurseSphere Study Tutor. I'm currently running in offline mode because the AI API key isn't configured. 

To get Socratic NGN tutoring, please add a valid GEMINI_API_KEY to your environment variables.

In the meantime, here's how I can help you with NGN preparation:
• SATA questions: I'll guide you through plus-minus scoring
• Matrix/Grid: I'll help you map findings to clinical indications  
• Bowtie/Cloze: I'll break down each dropdown segment
• Framework: I'll map everything to NCJMA, ABCs, and Maslow

Ask me a nursing question and I'll respond with Socratic guiding questions!`,

    'migration-advisor': `I'm the NurseSphere Migration Advisor. I'm currently in offline mode.

I can help you with:
• Licensing pathways for USA (NCLEX), UK (NMC), Canada, Australia (AHPRA), UAE
• Regulator body identification and requirements
• Document checklists for credential evaluation
• English proficiency test guidance (IELTS, OET)
• Visa and work permit information

Please add a GEMINI_API_KEY for full AI-powered migration advice.`,

    motivation: `I'm your NurseSphere Motivation Coach! Even in offline mode, I'm here for you.

Remember: every nurse faces challenges, and every small step counts. Your study streak, your clinical hours, your certification goals - they all matter.

If you're feeling burned out:
• Take a 5-minute break and breathe
• Drink water and stretch
• Connect with a peer in the community
• Celebrate what you accomplished today, no matter how small

You've got this. Keep going, one shift at a time.`,

    'job-match': `I'm the NurseSphere Job Match Agent. I'm in offline mode.

I can help you with:
• Specialty matching (ICU, ER, OR, Pediatrics, etc.)
• Resume and CV optimization
• Interview preparation for nursing roles
• Salary negotiation guidance
• Career pathway planning (RN → NP → CRNA)
• Travel nursing vs. permanent positions

Please configure GEMINI_API_KEY for personalized job matching.`,

    'community-assistant': `I'm the NurseSphere Community Assistant. I'm in offline mode.

I can help you with:
• Drafting community posts about NCLEX, migration, or clinical topics
• Finding study partners and peer support
• Understanding community guidelines
• Professional networking tips
• Study group coordination

Please add a GEMINI_API_KEY for community AI assistance.`,

  };

  return fallbackResponses[agent];
}