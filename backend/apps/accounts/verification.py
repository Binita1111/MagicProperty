"""Email address confirmation: a signed, expiring link emailed at registration. Verifying is NOT required to log in."""
from django.conf import settings
from django.core import signing
from django.core.signing import BadSignature, SignatureExpired

from apps.notifications import emails

SALT = "magicproperty.verify-email"


def make_token(user):
    # bound to the user id AND the current email, so a link for an old address can never verify a new one
    return signing.dumps({"u": user.pk, "e": user.email}, salt=SALT)


def read_token(token, user_model):
    """Return the user the token belongs to, or None (bad signature, expired, wrong email, deleted user)."""
    max_age = settings.EMAIL_VERIFICATION_MAX_AGE_DAYS * 86400
    try:
        data = signing.loads(token, salt=SALT, max_age=max_age)
        user = user_model.objects.get(pk=data["u"], is_active=True)
    except (BadSignature, SignatureExpired, KeyError, TypeError, user_model.DoesNotExist):
        return None
    return user if user.email == data.get("e") else None


def send_verification_email(user, welcome=False):
    link = emails.site_url(f"/verify-email?token={make_token(user)}")
    days = settings.EMAIL_VERIFICATION_MAX_AGE_DAYS
    paragraphs = (["Thank you for joining MagicProperty. Your account is ready to use."] if welcome else []) + [
        "Please confirm that this is your email address so we can reach you about your listings, inquiries and payments.",
        f"The link works for {days} day{'s' if days != 1 else ''}."]
    return emails.send_email(user.email, "Welcome to MagicProperty - please confirm your email" if welcome else "Confirm your email address",
                             "Welcome to MagicProperty" if welcome else "Confirm your email address", paragraphs,
                             greeting=emails.greeting_for(user), button=("Confirm my email", link),
                             note="If you did not create this account, you can ignore this email.", essential=True)
