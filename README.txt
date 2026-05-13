ServiceNow Work Notes Highlighter
===================================
Version 1.0.0
Compatible with: Google Chrome, Microsoft Edge (Chromium)


WHAT IT DOES
------------
Applies a yellow (#FFFACD) background to Work Notes (Private) fields in
ServiceNow CSM so agents can instantly tell internal notes apart from
customer-facing comments.

Highlights two surfaces:
  1. The Compose editor when the "Work notes (Private)" tab is active
  2. Posted work note cards in the activity feed


INSTALL — GOOGLE CHROME
------------------------
1. Go to chrome://extensions
2. Turn on "Developer mode" (top-right corner)
3. Click "Load unpacked"
4. Select the sn-worknotes-highlighter folder
5. Active immediately — no restart needed


INSTALL — MICROSOFT EDGE
-------------------------
1. Go to edge://extensions
2. Turn on "Developer mode" (bottom-left of the sidebar)
3. Click "Load unpacked"
4. Select the sn-worknotes-highlighter folder
5. Active immediately — no restart needed


UNINSTALL
---------
Chrome: chrome://extensions → find the extension → Remove
Edge:   edge://extensions   → find the extension → Remove


NOTES
-----
- Runs only on *.service-now.com — no access to any other site.
- Requires no special browser permissions.
- If your instance uses a custom domain, open manifest.json and add it
  to the "matches" array, then reload the extension.
