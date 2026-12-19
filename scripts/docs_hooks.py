from __future__ import annotations
"""MkDocs hook: keeps links that leave the docs folder working on the public site.

The pages link to examples, the specification and the source with relative paths, such as
`../examples/acme-retail/workspace.topo`. Those are right on GitHub and in an editor, but they point outside
the folder MkDocs builds. This turns them into links to the same files on GitHub, in the published site only.
"""
import re

BASE = "https://github.com/gautampachnanda101/topologue"
# A link whose target climbs out of docs/ into one of the repository's own folders or files.
OUTSIDE = re.compile(r"\]\((?:\.\./)+((?:examples|packages|scripts|e2e|\.github)(?:/[^)#\s]*)?|SPEC\.md|README\.md|AGENTS\.md|Makefile|mkdocs\.yml)(#[^)\s]*)?\)")


def _target(path: str, anchor: str | None) -> str:
    # A name with a dot, or a trailing slash decides file or folder; the examples are folders.
    kind = "blob" if re.search(r"\.[A-Za-z0-9]+$", path) else "tree"
    return f"]({BASE}/{kind}/main/{path.rstrip('/')}{anchor or ''})"


def on_page_markdown(markdown, **_):
    return OUTSIDE.sub(lambda m: _target(m.group(1), m.group(2)), markdown)
