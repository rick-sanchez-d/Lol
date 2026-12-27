# Card Summoners
Upload all these files (no folders) to your GitHub repository. Vercel redeploys by itself.
Files: server.js, index.html, package.json, card.json, abilities.json, pack.json

In Vercel you need: Upstash Redis connected (Storage tab). Optional: SMTP_HOST, SMTP_USER, SMTP_PASS for reset emails.
After deploying, open /gif-test to check GIF cards.
Admin: sign up in the game first, then add ADMIN_USER=your username in Vercel (Settings, Environment Variables) and redeploy.
Also upload ui.js and social.js.
Admin site: add ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) in Vercel, redeploy, open /admin.
