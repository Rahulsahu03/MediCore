# AI Agent Documentation

## 1. AI Integration Goals

MediCore leverages AI to assist healthcare providers in:
- Summarizing complex patient histories.
- Identifying potential diagnostic patterns.
- Recommending treatment plans based on clinical guidelines.
- Flagging potential drug interactions or allergies.

## 2. Architecture

The AI module is integrated into the Node.js backend but designed to be provider-agnostic.

### 2.1 Provider Strategy
1. **Primary:** OpenAI (GPT-4 or GPT-3.5-Turbo).
2. **Mock:** Built-in deterministic provider for local development and testing.
3. **Fallback:** If the primary provider fails, the system attempts a secondary model or returns a structured "Safety First" mock response.

## 3. Implementation Details

- **Service Location:** `backend/src/services/ai-service.js`
- **Controller:** `backend/src/controllers/ai.js`
- **Security:** AI endpoints check for `clinical_access` consent before processing patient data.

### 3.1 Prompt Engineering
The system uses structured system prompts to ensure the AI:
- Acts as a medical assistant.
- Clearly states it is an AI and not a substitute for professional judgment.
- Uses evidence-based clinical terminology.
- Follows a structured JSON output format.

## 4. Resilience & Safety

- **Timeouts:** 10s hard timeout to prevent blocking.
- **Graceful Degradation:** If the AI service is unavailable, the UI shows a "Clinical Insights Unavailable" message rather than crashing.
- **Data Privacy:** PII (Personally Identifiable Information) is minimized in prompts sent to external providers (Phase 2b goal).

## 5. Usage Example

```bash
POST /api/v1/ai/insights
{
  "patient_id": "uuid",
  "context": "Recent lab results show elevated glucose",
  "include_history": true
}
```

---
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)
