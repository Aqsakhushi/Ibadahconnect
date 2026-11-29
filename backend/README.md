# Backend configuration

## Sponsor AI assistant

The sponsor dashboard AI chat uses an OpenAI-compatible chat-completions API. Set these variables in the backend environment, then restart the backend:

```env
AI_API_KEY=your-provider-api-key
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

`AI_BASE_URL` and `AI_MODEL` are optional when using those defaults. Compatible providers can be used by setting their API base URL, model, and key. Keep the key on the backend; do not add it to frontend environment variables. AI chat prompts are sent to the configured provider and may incur provider charges.
