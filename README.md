# Skyrobe

A private wardrobe for one person. It suggests outfits from the clothes you own and the weather outside, plans trips, and can answer through Alexa. The front page is a public showcase; everything else needs your password.

## On your Mac

Double-click `start.command`. The website is at http://localhost:4173 and the app at http://localhost:4173/app. No password is needed there, and only your own computer can reach it. Clothes and photos are kept in `data/`, which never goes to GitHub.

## Online: GitHub and Vercel

1. Put this folder in a **private** GitHub repository.
2. In Vercel choose Add New, Project, and import the repository. Leave the build settings alone.
3. Add an environment variable `WARDROBE_PASSWORD` with at least 12 characters, then deploy.
4. In the project's Storage tab add a **Neon** Postgres database and connect it, which sets `DATABASE_URL`. Then redeploy.

Until both are in place the app shows "Almost ready" and stays shut. Every push to GitHub deploys again. The online wardrobe has its own database: it starts with samples and does not contain what is on your Mac.

Optional variables: `ANTHROPIC_API_KEY` lets Claude do the styling, `WARDROBE_NAME` changes the name shown. Changing the password signs every device out.

## Alexa

1. At https://developer.amazon.com/alexa/console/ask create a skill with the same Amazon account as your Echo: Custom model, Provision your own, language English (US).
2. Under Interaction Model, JSON Editor, paste `alexa/en-US.json`, save and build.
3. Under Endpoint choose HTTPS and enter `https://<your address>/alexa`. For the certificate choose the option for a sub-domain with a wildcard certificate.
4. Copy the skill ID (`amzn1.ask.skill...`) into a Vercel variable `ALEXA_SKILL_ID` and redeploy.
5. Under Test, switch testing to Development.

Then say "Alexa, ask sky robe what to wear", "...what to wear tomorrow", or "Alexa, tell sky robe I'm going out with friends, suggest an outfit". After an update to `alexa/en-US.json`, repeat step 2. Open the app at least once a week: each visit saves the coming seven days for Alexa.

## How outfits are chosen

- Warmth, rain, wind and the occasion come first.
- Colours follow a hand-picked set of 34 quieter combinations from Sanzo Wada's *A Dictionary of Color Combinations*. Garments are matched to the nearest colours in the book.
- Style is clean, minimal and classic: shirts, fine knits, wool, leather shoes. Sporty and technical pieces wait for active days or bad weather.

## Files

`api/index.py` is Vercel's way in, `wardrobe.py` the server, `storage.py` files or Postgres, `alexa.py` the voice skill, `pages/` the three pages, `public/` scripts, styles and data.

Colour data in `public/wada.json` is a selection from https://github.com/mattdesl/dictionary-of-colour-combinations (MIT License, Copyright (c) 2020 Matt DesLauriers), based on data compiled by Dain M. Blodorn Kim. Weather by Open-Meteo.
