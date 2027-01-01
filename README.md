# Family archive starter

Everything you need to research your family with Claude and keep the results in a private, searchable family site: a tree, pictures, documents, a map, stories and open questions, in English and Hebrew.

It comes from a real project that grew from a handful of known relatives to about 140 people, seven proven generations and more than 100 pictures and documents. None of that family's data is here. **The family in this repo is invented**, so you can see how things work before you replace it.

## Start here

You need a Mac or Linux computer with `git`, `python3` and `npm`, and [Claude Code](https://claude.com/claude-code). For archives that need a sign-in, also install the Claude in Chrome extension.

1. **Make your own copy.** On GitHub press *Use this template*, then *Create a new repository*, and choose **Private**. It will hold living people's names.
2. **Install.** Clone your copy, open a terminal in its folder and run:
   ```
   python3 -m pip install pillow
   ./setup.sh
   ./view.sh
   ```
   Open http://localhost:5273. You should see the Example family.
3. **Write down what you know.** Fill in [docs/1-first-interview.md](docs/1-first-interview.md). Phone the oldest relatives now: no archive can replace them.
4. **Open Claude Code in this folder** and paste the first prompt from [docs/5-prompts.md](docs/5-prompts.md). Claude reads `CLAUDE.md` and puts your family into `family.py`.
5. **Research**, one person at a time, with [docs/2-method.md](docs/2-method.md) and [docs/3-archives.md](docs/3-archives.md).
6. **Share it with the family** when you are ready: [docs/6-private-website.md](docs/6-private-website.md).

## What is where

| File | What it is |
|---|---|
| `family.py` | **The only file with facts.** People, families, sources, stories, open questions, pictures |
| `hebrew.py` | The Hebrew for every text. Leave it alone if you only need English |
| `sources/` | Scans, photos and clippings |
| `RESEARCH.md` | The research diary: what was searched, what was found, what was not |
| `CONTACTS.md` | Who was written to and what they answered. Make it from `CONTACTS.example.md`. It stays on your computer |
| `letters/` | Letters to archives, in English, Slovak and Ukrainian |
| `docs/` | The guides |
| `CLAUDE.md` | The rules Claude follows here |
| `netlify/ask.js` | The *Ask Claude* box of the private website. It needs your own key: [docs/6-private-website.md](docs/6-private-website.md) |
| `build/`, `netlify/` | The machinery. You should not need to touch it |
| `data/` | Made by the build: a GEDCOM file that any genealogy program opens, and JSON |

## Everyday commands

| Command | What it does |
|---|---|
| `./view.sh` | Rebuilds and shows the archive on your computer |
| `./publish.sh` | Rebuilds the private website. Commit and push to put it online |
| `SHOW_LIVING=0 python3 build/build.py` | Makes a version with living people hidden, for showing outside the family |
| `python3 build/test_build.py` | Checks that the safety stops work |

## Credits

The viewer is [Found](https://github.com/0xBreadguy/found) by 0xBreadguy, MIT license. `setup.sh` downloads it and applies `build/found.patch`: Hebrew and right-to-left, a "Whole family" tree with everyone on one page, brothers and sisters named, in-laws and cousins, and smaller fixes.
