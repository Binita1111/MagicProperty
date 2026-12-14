"""Send one tiny real request to the configured AI provider. Costs a few tokens; prints no secrets.

    python manage.py check_chatbot
"""
from django.core.management.base import BaseCommand

from apps.chatbot import ai_client


class Command(BaseCommand):
    help = "Verify the AI provider configuration with one small request."

    def handle(self, *args, **opts):
        d = ai_client.describe()
        self.stdout.write(f"AI_PROVIDER={d['provider']}  AI_MODEL={d['model'] or '(not set)'}  configured={d['configured']}")
        if not d["configured"]:
            self.stdout.write(self.style.WARNING("Not configured: the assistant will use its labelled fallback answers. "
                                                 "Set AI_PROVIDER, AI_API_KEY and AI_MODEL (and AI_BASE_URL for 'openai') in .env."))
            return
        try:
            out = ai_client.get_client().complete("Reply with exactly: OK", [{"role": "user", "content": "ping"}])
        except ai_client.AIUnavailable as exc:
            self.stdout.write(self.style.ERROR(f"The provider did not answer ({exc}). Check the key, model name, base URL and network access."))
            return
        self.stdout.write(self.style.SUCCESS(f"Provider answered. model={out.model} tokens in/out={out.input_tokens}/{out.output_tokens}"))
