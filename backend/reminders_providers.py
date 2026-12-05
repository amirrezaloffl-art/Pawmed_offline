"""
Reminder delivery adapters (SMS / WhatsApp).

NOTHING IS CONNECTED YET — by design. Every adapter below is a placeholder that
refuses to send, so no message can leave the clinic until a real gateway is
implemented and switched on.

To go live later (see NEXT-STEPS.md §3):
  1. Implement `send()` in the matching adapter (e.g. KavenegarProvider) using the
     gateway's HTTP API. Read credentials from environment variables only, e.g.
     KAVENEGAR_API_KEY — never store them in the database or the UI.
  2. Set `implemented = True` on that adapter.
  3. In Settings → Reminders choose the provider and turn on "Enable sending".
"""
from dataclasses import dataclass
from typing import Optional


@dataclass
class SendResult:
    ok: bool
    provider_ref: Optional[str] = None
    error: Optional[str] = None


class ProviderNotReady(Exception):
    pass


class BaseProvider:
    key = "base"
    label = "Base"
    channels = ("sms",)
    implemented = False

    def send(self, to_phone: str, text: str, channel: str = "sms", sender: Optional[str] = None) -> SendResult:
        raise ProviderNotReady(f"{self.label} is not connected yet")


class DisabledProvider(BaseProvider):
    key = "disabled"
    label = "Disabled (record only)"
    channels = ("sms", "whatsapp")


class KavenegarProvider(BaseProvider):
    key = "kavenegar"
    label = "Kavenegar (SMS)"
    # TODO(activate): POST https://api.kavenegar.com/v1/{API_KEY}/sms/send.json
    #   params: receptor=<to_phone>, message=<text>, sender=<sender line>
    #   API key from os.environ["KAVENEGAR_API_KEY"].


class SmsIrProvider(BaseProvider):
    key = "smsir"
    label = "SMS.ir (SMS)"
    # TODO(activate): POST https://api.sms.ir/v1/send/bulk  (header X-API-KEY)
    #   body: {lineNumber, messageText, mobiles:[...]}; key from os.environ["SMSIR_API_KEY"].


class GhasedakProvider(BaseProvider):
    key = "ghasedak"
    label = "Ghasedak (SMS)"
    # TODO(activate): Ghasedak REST send endpoint; key from os.environ["GHASEDAK_API_KEY"].


class WhatsAppCloudProvider(BaseProvider):
    key = "whatsapp"
    label = "WhatsApp Business (Cloud API)"
    channels = ("whatsapp",)
    # TODO(activate): POST https://graph.facebook.com/v20.0/<PHONE_NUMBER_ID>/messages
    #   Bearer token from os.environ["WHATSAPP_TOKEN"]; reminders outside the 24h window
    #   must use a pre-approved message template.


PROVIDERS = {p.key: p() for p in (DisabledProvider, KavenegarProvider, SmsIrProvider, GhasedakProvider, WhatsAppCloudProvider)}


def provider_catalog():
    return [{"key": p.key, "label": p.label, "implemented": p.implemented, "channels": list(p.channels)}
            for p in PROVIDERS.values()]


def get_provider(key: str) -> BaseProvider:
    return PROVIDERS.get(key or "disabled", PROVIDERS["disabled"])


def normalize_phone(raw: Optional[str]) -> Optional[str]:
    """Iranian mobile → 09xxxxxxxxx. Accepts +98 / 0098 / 98 / Persian digits. None if unusable."""
    if not raw:
        return None
    trans = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    digits = "".join(ch for ch in raw.translate(trans) if ch.isdigit())
    if digits.startswith("0098"):
        digits = "0" + digits[4:]
    elif digits.startswith("98") and len(digits) == 12:
        digits = "0" + digits[2:]
    elif digits.startswith("9") and len(digits) == 10:
        digits = "0" + digits
    return digits if len(digits) == 11 and digits.startswith("09") else (digits or None)
