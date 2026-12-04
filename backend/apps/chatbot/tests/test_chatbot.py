import io
import json
import urllib.error
from unittest import mock

from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.chatbot import ai_client
from apps.chatbot.models import Conversation, Message
from apps.properties.models import Property
from apps.services.models import ServiceProvider


class FakeClient:
    def __init__(self, text="General info about construction."):
        self.text, self.calls = text, []

    def complete(self, system, messages):
        self.calls.append((system, messages))
        return self.text


class ChatbotTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.prop = Property.objects.create(seller=self.seller, category=self.house, title="Sunny house Pokhara",
                                            price=7_000_000, district="Pokhara", municipality="M", status="approved")
        Property.objects.create(seller=self.seller, category=self.house, title="Secret pending Pokhara", price=1,
                                district="Pokhara", municipality="M", status="pending")
        self.conv = Conversation.objects.create(user=self.buyer)

    def send(self, text, user=None, conv=None):
        c = self.client_for(user or self.buyer)
        return c.post(f"/api/chatbot/conversations/{(conv or self.conv).id}/messages/", {"content": text}, format="json")

    def test_auth_required(self):
        self.assertEqual(APIClient().get("/api/chatbot/conversations/").status_code, 401)
        self.assertEqual(APIClient().post("/api/chatbot/conversations/").status_code, 401)

    def test_users_cannot_access_others_conversations(self):
        o = self.client_for(self.seller)
        self.assertEqual(o.get("/api/chatbot/conversations/").data["count"], 0)
        self.assertEqual(o.get(f"/api/chatbot/conversations/{self.conv.id}/").status_code, 404)
        self.assertEqual(self.send("hi", user=self.seller).status_code, 404)
        self.assertEqual(o.delete(f"/api/chatbot/conversations/{self.conv.id}/").status_code, 404)

    def test_ai_reply_is_grounded_and_history_stored(self):
        fake = FakeClient()
        with mock.patch("apps.chatbot.ai_client.get_client", return_value=fake):
            r = self.send("Find a house in Pokhara")
        self.assertEqual(r.status_code, 201)
        self.assertFalse(r.data["assistant_message"]["is_fallback"])
        self.assertTrue(r.data["assistant_message"]["ai_generated"])
        self.assertIn("not verified", r.data["disclaimer"])
        system = fake.calls[0][0]
        self.assertIn("Sunny house Pokhara", system)          # real listing supplied to the AI
        self.assertNotIn("Secret pending", system)            # unapproved listing never leaked
        self.assertEqual([x["id"] for x in r.data["assistant_message"]["references"]], [self.prop.id])
        self.assertEqual(Message.objects.filter(conversation=self.conv).count(), 2)
        d = self.client_for(self.buyer).get(f"/api/chatbot/conversations/{self.conv.id}/").data
        self.assertEqual(len(d["messages"]), 2)
        self.assertIn("disclaimer", d)

    def test_fallback_without_configuration(self):
        with override_settings(AI_PROVIDER="none", AI_API_KEY=""):
            r = self.send("house in Pokhara")
        m = r.data["assistant_message"]
        self.assertEqual(r.status_code, 201)
        self.assertTrue(m["is_fallback"])
        self.assertFalse(m["ai_generated"])
        self.assertIn("Sunny house Pokhara", m["content"])

    def test_fallback_when_no_matches(self):
        r = self.send("zzzzzz qqqqqq")
        self.assertIn("could not find", r.data["assistant_message"]["content"])
        self.assertEqual(r.data["assistant_message"]["references"], [])

    def test_ai_errors_trigger_fallback_not_500(self):
        with mock.patch("apps.chatbot.ai_client.get_client", side_effect=ai_client.AIUnavailable("x")):
            self.assertTrue(self.send("hello").data["assistant_message"]["is_fallback"])

    def test_client_handles_timeout_and_http_errors(self):
        c = ai_client.AnthropicClient("k", "m", 1, 10)
        for exc in (urllib.error.URLError("down"), TimeoutError(), urllib.error.HTTPError("u", 500, "e", {}, io.BytesIO(b""))):
            with mock.patch("urllib.request.urlopen", side_effect=exc):
                with self.assertRaises(ai_client.AIUnavailable):
                    c.complete("s", [{"role": "user", "content": "x"}])

    def test_client_parses_success_and_never_sends_key_in_body(self):
        payload = json.dumps({"content": [{"type": "text", "text": "Hello"}]}).encode()
        resp = mock.MagicMock()
        resp.__enter__.return_value.read.return_value = payload
        with mock.patch("urllib.request.urlopen", return_value=resp) as m:
            self.assertEqual(ai_client.AnthropicClient("SECRETKEY", "m", 1, 10).complete("s", [{"role": "user", "content": "x"}]), "Hello")
        req = m.call_args[0][0]
        self.assertNotIn(b"SECRETKEY", req.data)
        with mock.patch("urllib.request.urlopen", return_value=mock.MagicMock(**{"__enter__.return_value.read.return_value": b'{"content": []}'})):
            with self.assertRaises(ai_client.AIUnavailable):
                ai_client.AnthropicClient("k", "m", 1, 10).complete("s", [])

    def test_get_client_requires_config(self):
        with override_settings(AI_PROVIDER="anthropic", AI_API_KEY="", AI_MODEL="m"):
            with self.assertRaises(ai_client.AIUnavailable):
                ai_client.get_client()
        with override_settings(AI_PROVIDER="anthropic", AI_API_KEY="k", AI_MODEL="m"):
            self.assertIsInstance(ai_client.get_client(), ai_client.AnthropicClient)

    def test_validation(self):
        self.assertEqual(self.send("").status_code, 400)
        self.assertEqual(self.send("x" * 2001).status_code, 400)
        self.assertEqual(self.client_for(self.buyer).post(f"/api/chatbot/conversations/{self.conv.id}/messages/", {}, format="json").status_code, 400)

    def test_provider_lookup_and_create_conversation(self):
        ServiceProvider.objects.create(user=self.provider_user, display_name="Mason Ram Kathmandu")
        r = self.send("need a mason in Kathmandu")
        self.assertEqual(r.data["assistant_message"]["references"][0]["type"], "provider")
        c = self.client_for(self.buyer)
        new = c.post("/api/chatbot/conversations/")
        self.assertEqual(new.status_code, 201)
        self.assertEqual(Conversation.objects.get(pk=new.data["id"]).user, self.buyer)
        self.assertEqual(c.delete(f"/api/chatbot/conversations/{new.data['id']}/").status_code, 204)
