tags: Improvement, Bug Fix, Stable

# FeatherType v1.2.0

Your work is safer, big documents stay fast, and the web editor now works offline.

## Highlights

- **No more lost text** — cancelling a save keeps the tab open, closing the window with unsaved tabs asks first, and edits typed during a save stay marked as unsaved
- **Word files are never overwritten by accident** — saving a document opened from `.docx` now asks where to save it as Markdown; the original Word file stays untouched
- **DOCX export works again** — Export as DOCX produces a valid Word file on the web and on desktop
- **Big documents stay smooth** — the preview renders in the background, so typing stays responsive in multi-megabyte files
- **Works offline on the web** — after one visit, the web editor loads and saves without a connection
- **Sessions survive large files** — open tabs are restored safely even when a document is too big to store, and desktop tabs reload changes made to their files outside FeatherType

## Also in this release

- New tab shortcuts: close (Ctrl+W, or Alt+W on the web), next and previous tab (Ctrl+Tab / Ctrl+Shift+Tab, or Alt+PageDown / Alt+PageUp on the web)
- Ctrl+Shift+P toggles the preview on every keyboard layout
- Shortcuts work with Caps Lock on, and Ctrl+I italicises just the word under the cursor
- Bold, italic, code, lists and tables behave correctly in tricky Markdown
- Links open in your browser instead of inside the app, and remote images show in the desktop preview
- Images from imported Word files show in the preview
- Full keyboard support for tabs, menus, dialogs and the table picker, plus better screen-reader labels and contrast
- The light theme no longer flashes dark when the desktop app starts
- The website loads much less code, so pages open faster
