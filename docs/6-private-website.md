# 6. A private website for the family

The site stands behind Google sign-in. Only addresses you invite get in, and not one picture or name is served to anybody else. If a setting is missing it stays closed.

You do these steps yourself, because they need your accounts. Claude can open the pages and explain. **Never paste a secret into the chat or into this repo.**

1. Run `./publish.sh`, commit and push. Your repo must be **private**.
2. **Netlify:** create an account, *Add new site*, *Import from GitHub*, choose your repo. The settings come from `netlify.toml`. The site says "not set up yet". That is right.
3. **Google:** at console.cloud.google.com create a project. Fill in the sign-in screen: *External*, home page `https://YOUR-SITE.netlify.app/about`, privacy page `https://YOUR-SITE.netlify.app/privacy`. Then *Credentials*, *Create OAuth client*, *Web application*, with this redirect address: `https://YOUR-SITE.netlify.app/auth/callback`. Publish the app, or only listed test users can sign in.
4. **Netlify, Environment variables:**

   | Name | Value |
   |---|---|
   | `GOOGLE_CLIENT_ID` | from Google |
   | `GOOGLE_CLIENT_SECRET` | from Google |
   | `SESSION_SECRET` | run `openssl rand -hex 32` and paste the result |
   | `ALLOWED_EMAILS` | your address. The first one is the owner |
5. *Deploys*, *Trigger deploy*. Then sign in.
6. Invite people at `https://YOUR-SITE.netlify.app/invite`. The site does not write to them: send them the link yourself.

## The question box (optional)

*Ask Claude* at the top of the site lets invited relatives ask about the family in everyday words, in English or Hebrew. It reads only this archive and explains how people are connected. Until you add a key it says it is not switched on.

1. At platform.claude.com create an API key and set a **monthly spend limit**. This is billed separately from a Claude subscription.
2. In Netlify, *Environment variables*, add `CLAUDE_API_KEY` with the key. Mark it as secret. Never put it in this repo or in a chat.
3. *Deploys*, *Trigger deploy*. Sign in and ask something.

Each person gets 40 questions a day. Change the number, or the Claude model, in the `const MODEL` line of `netlify/ask.js`. A question and the archive details needed to answer it go to Anthropic, including details of living people. The privacy page says so; tell your relatives too. The box works only on the website, not in `./view.sh`.

**Check it:** open the site in a private window. You must see only the sign-in page.

**Costs:** Netlify counts each deploy. We used up a month's allowance with about 28 small updates. Collect changes and publish once. Pushes that change only notes do not deploy.

**Living relatives:** ask them before their name and photo go online, also behind a sign-in. Leave out children's birth dates.
