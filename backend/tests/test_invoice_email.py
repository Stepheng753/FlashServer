"""Invoice email tests. Use a temporary database and never reach Gmail."""
import base64
import email
import os
import sys
import tempfile
import unittest
from email import policy
from unittest.mock import Mock, patch

from googleapiclient.errors import HttpError


from app.services.invoices import db
from app.services.invoices.richtext import to_html, to_text
from tests.support import Client

SEND_PATH = "app.services.invoices.mailer"


class InvoiceEmailTestCase(unittest.TestCase):

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db_patch = patch.object(db, "DB_PATH", os.path.join(tmp.name, "invoices.db"))
        db_patch.start()
        self.addCleanup(db_patch.stop)
        db.init_db()

        self.client = Client()

        self.sender_id = db.add_sender(name="Acme Tutoring", email="billing@example.com")
        self.client_id = db.add_client(name="Pat Parent", email="pat@example.com")

    def make_invoice(self, **extra):
        return db.create_invoice({
            "sender_id": self.sender_id,
            "client_id": self.client_id,
            "issue_date": "2026-12-01",
            "due_date": "2099-01-15",
            "items": [{"description": "Lesson", "quantity": 2, "unit_price": 50}],
            **extra
        })

    def make_preset(self, name="Monthly", **extra):
        return db.add_preset(self.client_id, name, sender_id=self.sender_id, **extra)

    def draft(self, invoice_id):
        return self.client.get(f"/api/invoices/{invoice_id}/email").get_json()

    def send(self, invoice_id, **overrides):
        body = {"to": "pat@example.com", "cc": "", "subject": "Hi", "message": "Body", **overrides}
        return self.client.post(f"/api/invoices/{invoice_id}/email", json=body)

    def test_default_draft_uses_client_email(self):
        draft = self.draft(self.make_invoice())
        self.assertEqual(draft["to"], "pat@example.com")
        self.assertIn("Acme Tutoring", draft["subject"])
        self.assertIn("$100.00", draft["message"])
        self.assertTrue(draft["attachment"].endswith("Pat Parent.pdf"))

    def test_recurring_invoice_uses_its_preset_and_fills_placeholders(self):
        self.make_preset(
            is_recurring=1, recurrence_type="monthly", recurrence_day=1,
            items=[{"description": "Lesson", "quantity": 1, "unit_price": 80}],
            email_to="a@example.com", email_cc="b@example.com",
            email_subject="{last_month} lessons {unknown}", email_message="Total {total}"
        )
        created = db.process_recurring_invoices("2026-12-01")["invoices"]
        draft = self.draft(created[0]["id"])
        self.assertEqual(draft["to"], "a@example.com")
        self.assertEqual(draft["cc"], "b@example.com")
        self.assertEqual(draft["subject"], "November lessons {unknown}")
        self.assertEqual(draft["message"], "Total $80.00")

    def test_manual_invoice_falls_back_only_when_one_preset_matches(self):
        invoice_id = self.make_invoice()
        self.make_preset(email_subject="Saved subject")
        self.assertEqual(self.draft(invoice_id)["subject"], "Saved subject")
        self.make_preset(name="Second", email_subject="Other subject")
        self.assertIsNone(self.draft(invoice_id)["preset_name"])

    def test_preset_api_saves_email_fields(self):
        res = self.client.post("/api/invoices/presets", json={
            "client_id": self.client_id, "preset_name": "P", "email_cc": "c@example.com"
        })
        preset_id = res.get_json()["preset_id"]
        self.assertEqual(db.get_preset_by_id(preset_id)["email_cc"], "c@example.com")
        self.client.put(f"/api/invoices/presets/{preset_id}", json={"preset_name": "P", "email_subject": "S"})
        self.assertEqual(db.get_preset_by_id(preset_id)["email_subject"], "S")

    def test_draft_appends_sender_signature_and_escapes_values(self):
        db.update_client(self.client_id, name="A <b> & Co", email="pat@example.com")
        res = self.client.put(f"/api/invoices/senders/{self.sender_id}", json={
            "name": "Acme Tutoring", "email_signature": "<div><b>Thanks!</b></div>"
        })
        self.assertEqual(res.status_code, 200)
        message = self.draft(self.make_invoice())["message"]
        self.assertIn("Hi A &lt;b&gt; &amp; Co,<br>", message)
        self.assertTrue(message.endswith("<br><br><div><b>Thanks!</b></div>"))

    def test_sanitizer_keeps_formatting_and_drops_active_content(self):
        dirty = (
            '<div style="font-family:\'times new roman\',serif;position:fixed" onclick="x()"><b>Bold</b>'
            '<script>alert(1)</script><img src=x onerror=y><a href="javascript:z()">bad</a>'
            '<a href="https://example.com">site</a><ul><li><i>one</i></ul></div>'
        )
        clean = to_html(dirty)
        self.assertIn("<b>Bold</b>", clean)
        self.assertIn("font-family:&#x27;times new roman&#x27;,serif", clean)
        self.assertIn('<a href="https://example.com">site</a>', clean)
        self.assertIn("<ul><li><i>one</i></li></ul></div>", clean)
        for banned in ("script", "alert", "onclick", "onerror", "<img", "javascript", "position"):
            self.assertNotIn(banned, clean)
        self.assertEqual(to_text(clean), "Boldbadsite (https://example.com)\n- one")
        self.assertEqual(to_html("<div><br></div>"), "")
        self.assertEqual(to_html('<span style="font-size: 0.95rem;">a</span>'), "<span>a</span>")
        self.assertIn("font-size:small", to_html('<span style="font-size:small">a</span>'))
        self.assertEqual(to_html("Mail <me@example.com>\nbye"), "Mail &lt;me@example.com&gt;<br>bye")

    @patch(f"{SEND_PATH}.get_credentials", return_value=object())
    @patch(f"{SEND_PATH}.build")
    def test_send_attaches_pdf_and_marks_draft_sent(self, mock_build, _creds):
        send = mock_build.return_value.users.return_value.messages.return_value.send
        send.return_value.execute.return_value = {"id": "abc"}
        invoice_id = self.make_invoice()

        res = self.send(invoice_id, cc="x@example.com; y@example.com",
                        message="Hi <b>Pat</b>,<br><br>Thanks")

        self.assertEqual(res.status_code, 200)
        raw = send.call_args.kwargs["body"]["raw"]
        message = email.message_from_bytes(base64.urlsafe_b64decode(raw), policy=policy.default)
        self.assertEqual(message["To"], "pat@example.com")
        self.assertEqual(message["Cc"], "x@example.com, y@example.com")
        self.assertEqual(message["Reply-To"], "billing@example.com")
        self.assertIn("Hi <b>Pat</b>,", message.get_body(("html",)).get_content())
        self.assertEqual(message.get_body(("plain",)).get_content().strip(), "Hi Pat,\n\nThanks")
        attachment = next(message.iter_attachments())
        self.assertEqual(attachment.get_content_type(), "application/pdf")
        self.assertTrue(attachment.get_content().startswith(b"%PDF"))
        self.assertEqual(db.get_invoice_by_id(invoice_id)["status"], "sent")

    @patch(f"{SEND_PATH}.get_credentials", return_value=object())
    @patch(f"{SEND_PATH}.build", side_effect=RuntimeError("gmail down"))
    def test_failed_send_leaves_status_unchanged(self, _build, _creds):
        invoice_id = self.make_invoice()
        self.assertEqual(self.send(invoice_id).status_code, 502)
        self.assertEqual(db.get_invoice_by_id(invoice_id)["status"], "draft")

    @patch(f"{SEND_PATH}.build")
    def test_rejects_bad_requests_without_sending(self, mock_build):
        invoice_id = self.make_invoice()
        self.assertEqual(self.send(invoice_id, to="").status_code, 400)
        self.assertEqual(self.send(invoice_id, cc="nope").status_code, 400)
        self.assertEqual(self.send(invoice_id, subject=" ").status_code, 400)
        form_post = self.client.post(f"/api/invoices/{invoice_id}/email", data="{}", content_type="text/plain")
        self.assertEqual(form_post.status_code, 415)
        with patch(f"{SEND_PATH}.get_credentials", return_value=None):
            self.assertEqual(self.send(invoice_id).status_code, 503)
        mock_build.assert_not_called()

    @patch(f"{SEND_PATH}.get_credentials", return_value=object())
    @patch(f"{SEND_PATH}.build")
    def test_save_draft_does_not_send_or_mark_sent(self, mock_build, _creds):
        users = mock_build.return_value.users.return_value
        create = users.drafts.return_value.create
        create.return_value.execute.return_value = {"id": "d1"}
        invoice_id = self.make_invoice()
        url = f"/api/invoices/{invoice_id}/email/draft"
        body = {"to": "pat@example.com", "subject": "Hi", "message": "Body"}

        self.assertEqual(self.client.post(url, json=body).get_json()["draft_id"], "d1")
        raw = create.call_args.kwargs["body"]["message"]["raw"]
        message = email.message_from_bytes(base64.urlsafe_b64decode(raw), policy=policy.default)
        self.assertEqual(next(message.iter_attachments()).get_content_type(), "application/pdf")
        users.messages.return_value.send.assert_not_called()
        self.assertEqual(db.get_invoice_by_id(invoice_id)["status"], "draft")

        create.return_value.execute.side_effect = HttpError(Mock(status=403, reason="scope"), b"{}")
        res = self.client.post(url, json=body)
        self.assertEqual(res.status_code, 503)
        self.assertIn("Re-authorize", res.get_json()["error"])


if __name__ == "__main__":
    unittest.main()
