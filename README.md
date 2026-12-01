# Sparq Labs landing page

A conversion page for med spas and home service businesses, with this flow: landing → qualification form → live Cal.com calendar → confirmation.

- `index.html` is the landing page and `thank-you.html` is the confirmation page.
- `assets/js/config.js` holds **all editable content and IDs** (VSL, Cal.com link, analytics IDs, qualifiers, team, case studies). It is public, so never put secrets in it.
- `api/lead.php` is the lead/booking relay to the CRM. Its secrets go in `api/config.php`, which is created from `config.example.php` and is git-ignored.
- `DEPLOY.md` covers Hostinger deployment and integrations.
- `IMPLEMENTATION_NOTES.md` covers the audit, the changes, QA results and outstanding items.

## Run locally

```bash
cp api/config.example.php api/config.php   # set backup_file to a local path for testing
php -S 127.0.0.1:8090 -t .
```
