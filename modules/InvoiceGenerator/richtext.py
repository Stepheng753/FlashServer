"""Allowlist HTML sanitizer and plain-text conversion for formatted email bodies."""
import re
from html import escape
from html.parser import HTMLParser

ALLOWED_TAGS = {
    "a", "b", "blockquote", "br", "div", "em", "font", "h1", "h2", "h3", "hr",
    "i", "li", "ol", "p", "s", "span", "strike", "strong", "u", "ul"
}
VOID_TAGS = {"br", "hr"}
BLOCK_TAGS = {"blockquote", "div", "h1", "h2", "h3", "hr", "li", "ol", "p", "ul"}
# Their contents are dropped too, not just the tags
DISCARD_TAGS = {"head", "script", "style", "title"}
# Colors are left out so pasted black text stays readable in the dark theme editor
ALLOWED_STYLES = {"font-family", "font-size", "font-style", "font-weight", "text-align", "text-decoration"}
SAFE_STYLE_VALUE = re.compile(r"^[\w\s,.%'\"-]+$")
SAFE_LINK = re.compile(r"^(https?://|mailto:|tel:)", re.IGNORECASE)
HTML_HINT = re.compile(r"</?(%s)\b[^<>]*>" % "|".join(sorted(ALLOWED_TAGS)), re.IGNORECASE)


def _clean_style(value):
    kept = []
    for declaration in (value or "").split(";"):
        name, _, setting = declaration.partition(":")
        name, setting = name.strip().lower(), setting.strip()
        # The browser copies the editor's own rem size onto text while it is being edited
        if name == "font-size" and setting.lower().endswith("rem"):
            continue
        if name in ALLOWED_STYLES and SAFE_STYLE_VALUE.match(setting):
            kept.append(f"{name}:{setting}")
    return ";".join(kept)


def _clean_attrs(tag, attrs):
    cleaned = []
    for name, value in attrs:
        value = value or ""
        if name == "style":
            value = _clean_style(value)
        elif tag == "a" and name == "href":
            value = value.strip() if SAFE_LINK.match(value.strip()) else ""
        elif not (tag == "font" and name in ("face", "size")):
            continue
        if value:
            cleaned.append(f' {name}="{escape(value)}"')
    return "".join(cleaned)


class _Sanitizer(HTMLParser):

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.html = []
        self.text = []
        self.open_tags = []
        self.links = []
        self.discarding = 0

    def _newline(self):
        if self.text and not self.text[-1].endswith("\n"):
            self.text.append("\n")

    def handle_starttag(self, tag, attrs):
        if tag in DISCARD_TAGS:
            self.discarding += 1
        if self.discarding or tag not in ALLOWED_TAGS:
            return
        self.html.append(f"<{tag}{_clean_attrs(tag, attrs)}>")
        if tag == "br":
            self.text.append("\n")
            return
        if tag in BLOCK_TAGS:
            self._newline()
        if tag == "li":
            self.text.append("- ")
        if tag == "a":
            self.links.append((dict(attrs).get("href") or "", len(self.text)))
        if tag not in VOID_TAGS:
            self.open_tags.append(tag)

    def handle_endtag(self, tag):
        if tag in DISCARD_TAGS:
            self.discarding = max(0, self.discarding - 1)
            return
        if self.discarding or tag not in self.open_tags:
            return
        # Close anything left open inside this tag so the output stays balanced
        while self.open_tags:
            current = self.open_tags.pop()
            self._close(current)
            if current == tag:
                break

    def _close(self, tag):
        self.html.append(f"</{tag}>")
        if tag == "a" and self.links:
            href, start = self.links.pop()
            label = "".join(self.text[start:]).strip()
            if SAFE_LINK.match(href) and href.split(":", 1)[-1].strip("/") not in label:
                self.text.append(f" ({href})")
        if tag in BLOCK_TAGS:
            self._newline()

    def handle_data(self, data):
        if self.discarding:
            return
        self.html.append(escape(data, quote=False))
        # Source newlines are just whitespace in HTML
        self.text.append(re.sub(r"[ \t\r\n]+", " ", data).replace("\xa0", " "))

    def result(self):
        self.close()
        while self.open_tags:
            self._close(self.open_tags.pop())
        return "".join(self.html), "".join(self.text).strip()


def _parse(value):
    parser = _Sanitizer()
    parser.feed(value)
    return parser.result()


def to_html(value):
    """
    Returns safe HTML for a message that may be formatted or plain text.
    An editor holding no visible text yields an empty string.
    """
    value = value or ""
    if not HTML_HINT.search(value):
        return escape(value.strip(), quote=False).replace("\r\n", "\n").replace("\n", "<br>")
    html, text = _parse(value)
    return html if text or "<hr" in html else ""


def to_text(html):
    """Plain-text alternative of a formatted message."""
    return _parse(html or "")[1]
